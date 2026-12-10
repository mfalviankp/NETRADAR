import axios from "axios";

import type {
    StaticThresholdKey,
    ThresholdPair,
} from "./settingsApi";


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


// ==========================================
// DYNAMIC ANOMALY CONFIGURATION
// ==========================================

export interface StaticThresholdConfiguration
    extends ThresholdPair {

    direction: "high" | "low";
}

export interface AnomalyConfiguration {

    adaptive_enabled: boolean;

    warning_z_score: number;

    critical_z_score: number;

    static_thresholds: Record<
        StaticThresholdKey,
        StaticThresholdConfiguration
    >;
}


// ==========================================
// ALERT TYPES
// ==========================================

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


// ==========================================
// TELEMETRY TYPES
// ==========================================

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


// ==========================================
// ANOMALY SNAPSHOT
// ==========================================

export interface AnomalySnapshot {
    engine_id: string;
    status: EngineStatus;
    timestamp: string;
    network_generation: number;
    wifi_connected: boolean | null;

    configuration?: AnomalyConfiguration;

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


// ==========================================
// API CONFIGURATION
// ==========================================

export const ANOMALY_WS_URL =
    "ws://127.0.0.1:8000/api/anomalies/ws";

const client = axios.create({
    baseURL: "http://127.0.0.1:8000",
    timeout: 5000,
});


// ==========================================
// SNAPSHOT VALIDATION
// ==========================================

const THRESHOLD_KEYS: StaticThresholdKey[] = [
    "internet_latency",
    "gateway_latency",
    "internet_jitter",
    "packet_loss",
    "wifi_signal",
];

function validConfiguration(
    config: AnomalyConfiguration,
): boolean {

    if (
        !config
        || typeof config !== "object"
        || typeof config.adaptive_enabled !== "boolean"
        || !Number.isFinite(config.warning_z_score)
        || !Number.isFinite(config.critical_z_score)
        || config.warning_z_score < 1
        || config.warning_z_score > 10
        || config.critical_z_score > 20
        || config.warning_z_score >= config.critical_z_score
        || !config.static_thresholds
    ) {
        return false;
    }

    return THRESHOLD_KEYS.every((key) => {

        const threshold = config.static_thresholds[key];

        if (
            !threshold
            || !Number.isFinite(threshold.warning)
            || !Number.isFinite(threshold.critical)
        ) {
            return false;
        }

        if (key === "wifi_signal") {

            return (
                threshold.direction === "low"
                && threshold.critical >= -120
                && threshold.warning <= -1
                && threshold.critical < threshold.warning
            );
        }

        const maximum =
            key === "packet_loss" ? 100 : 5000;

        return (
            threshold.direction === "high"
            && threshold.warning >= 0
            && threshold.critical <= maximum
            && threshold.warning < threshold.critical
        );
    });
}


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

    if (
        data.configuration !== undefined
        && !validConfiguration(data.configuration)
    ) {
        throw new Error("Invalid anomaly configuration.");
    }

    return data as AnomalySnapshot;
}


// ==========================================
// GET ANOMALY SNAPSHOT
// ==========================================

export async function getAnomalySnapshot(
    signal?: AbortSignal,
): Promise<AnomalySnapshot> {

    const response = await client.get(
        "/api/anomalies",
        { signal },
    );

    return parseAnomalySnapshot(response.data);
}


// ==========================================
// ACKNOWLEDGE ALERT
// ==========================================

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
