import axios from "axios";

export type AlertSeverity =
    | "warning"
    | "critical";

export type EventSeverity =
    | AlertSeverity
    | "info";

export type SignalLevel =
    | "normal"
    | "warning"
    | "critical"
    | "unknown";

export type EngineStatus =
    | "waiting_for_wifi"
    | "disconnected"
    | "degraded"
    | "warming_up"
    | "monitoring";

export type TrafficDirection =
    | "download"
    | "upload";

export interface ActiveAlert {
    id: string;
    key: string;
    title: string;
    severity: AlertSeverity;
    message: string;
    value: number | null;
    unit: string;
    threshold: number | null;
    opened_at: string;
    updated_at: string;
    status: string;
    acknowledged_at: string | null;
    ended_at: string | null;
    end_reason: string | null;
}

export interface AlertEvent {
    id: string;
    alert_id: string;
    key: string;
    kind:
        | "opened"
        | "escalated"
        | "recovered"
        | "closed"
        | "acknowledged";
    title: string;
    severity: EventSeverity;
    message: string;
    value: number | null;
    unit: string;
    timestamp: string;
}

export interface AnomalySummary {
    active: number;
    critical: number;
    warnings: number;
    acknowledged: number;
    recovered: number;
    total_events: number;
}

export interface Baseline {
    sample_count: number;
    minimum_samples: number;
    ready: boolean;
    mean_mbps: number | null;
    std_mbps: number | null;
    z_score: number | null;
    warning_mbps: number | null;
    critical_mbps: number | null;
}

export interface TrafficPoint {
    timestamp: string;
    value: number | null;
    warning: number | null;
    critical: number | null;
    level: SignalLevel;
}

export interface Freshness {
    age_seconds: number | null;
    fresh: boolean;
}

export interface AnomalySnapshot {
    engine_id: string;
    status: EngineStatus;
    timestamp: string;
    network_generation: number;
    wifi_connected: boolean | null;

    freshness: Record<
        "wifi" | "traffic" | "latency",
        Freshness
    >;

    summary: AnomalySummary;

    baseline: Record<
        TrafficDirection,
        Baseline
    >;

    traffic_history: Record<
        TrafficDirection,
        TrafficPoint[]
    >;

    active_alerts: ActiveAlert[];
    events: AlertEvent[];
}

export const ANOMALY_WS_URL =
    "ws://127.0.0.1:8000/api/anomalies/ws";

const client = axios.create({
    baseURL: "http://127.0.0.1:8000",
    timeout: 5000,
});

// Basic response-envelope validation.

export function parseAnomalySnapshot(
    value: unknown,
): AnomalySnapshot {

    if (!value || typeof value !== "object") {
        throw new Error("Invalid anomaly response.");
    }

    const data = value as Partial<AnomalySnapshot>;

    if (
        typeof data.engine_id !== "string"
        || typeof data.timestamp !== "string"
        || !data.summary
        || !data.freshness
        || !data.baseline?.download
        || !data.baseline?.upload
        || !Array.isArray(data.active_alerts)
        || !Array.isArray(data.events)
        || !Array.isArray(data.traffic_history?.download)
        || !Array.isArray(data.traffic_history?.upload)
    ) {
        throw new Error("Invalid anomaly snapshot.");
    }

    return data as AnomalySnapshot;
}

export async function getAnomalySnapshot(
    signal?: AbortSignal,
): Promise<AnomalySnapshot> {

    const response = await client.get(
        "/api/anomalies",
        { signal },
    );

    return parseAnomalySnapshot(response.data);
}

export async function acknowledgeAlert(
    alertId: string,
): Promise<ActiveAlert> {

    const response = await client.post<ActiveAlert>(
        `/api/anomalies/${encodeURIComponent(alertId)}/acknowledge`,
        null,
        {
            headers: {
                "X-NETRADAR-Anomaly": "1",
            },
        },
    );

    return response.data;
}
