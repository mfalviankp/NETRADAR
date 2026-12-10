import {
    useEffect,
    useRef,
    useState,
} from "react";

import {
    Activity,
    AlertTriangle,
    Bell,
    BellOff,
    CheckCircle2,
    Clock,
    Settings,
    ShieldAlert,
    Wifi,
} from "lucide-react";

import {
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { useAnomalies } from "../hooks/useAnomalies";

import {
    useSharedSettings,
} from "../context/settingsContext";

import {
    acknowledgeAlert,
} from "../services/anomalyApi";

import type {
    EngineStatus,
    EventSeverity,
    TrafficDirection,
} from "../services/anomalyApi";


// ==========================================
// CONFIGURATION
// ==========================================

const PANEL =
    "min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-4 sm:p-5";

const ENGINE_LABELS: Record<EngineStatus, string> = {
    waiting_for_wifi: "Waiting for Wi-Fi",
    disconnected: "Wi-Fi Disconnected",
    degraded: "Telemetry Incomplete",
    warming_up: "Baseline Warm-up",
    monitoring: "Monitoring Active",
};

type BrowserPermission =
    | NotificationPermission
    | "unsupported";


// ==========================================
// FORMATTING UTILITIES
// ==========================================

function formatNumber(
    value: number | null | undefined,
    unit = "",
): string {

    if (
        typeof value !== "number"
        || !Number.isFinite(value)
    ) {
        return "--";
    }

    return (
        value.toLocaleString("en-US", {
            maximumFractionDigits: 3,
        })
        + (unit ? ` ${unit}` : "")
    );
}


function formatTime(value: string): string {

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "--"
        : date.toLocaleTimeString("id-ID");
}


// ==========================================
// BROWSER PERMISSION UTILITY
// ==========================================

function getBrowserPermission(): BrowserPermission {

    if (
        typeof window === "undefined"
        || !("Notification" in window)
        || !window.isSecureContext
    ) {
        return "unsupported";
    }

    return Notification.permission;
}


// ==========================================
// SEVERITY BADGE
// ==========================================

function SeverityBadge({
    severity,
}: {
    severity: EventSeverity;
}) {

    const color =
        severity === "critical"
            ? "border-red-500/30 bg-red-500/10 text-red-400"
            : severity === "warning"
                ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                : "border-blue-500/30 bg-blue-500/10 text-blue-400";

    return (
        <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${color}`}
        >
            {severity}
        </span>
    );
}


// ==========================================
// ANOMALY PANEL
// ==========================================

export default function AnomalyPanel() {

    // ======================================
    // ANOMALY DATA CONNECTION
    // ======================================

    const { snapshot, connection } = useAnomalies();


    // ======================================
    // SHARED SETTINGS
    // ======================================

    const { settings } = useSharedSettings();

    const notificationPreferences =
        settings?.notifications;


    // ======================================
    // COMPONENT STATE
    // ======================================

    const [direction, setDirection] =
        useState<TrafficDirection>("upload");

    const [filter, setFilter] =
        useState<"all" | EventSeverity>("all");

    const [notificationMessage, setNotificationMessage] =
        useState("");

    const [browserPermission, setBrowserPermission] =
        useState<BrowserPermission>(getBrowserPermission);

    const [ackBusy, setAckBusy] =
        useState<string | null>(null);

    const [actionError, setActionError] =
        useState("");


    // ======================================
    // EVENT DUPLICATION PROTECTION
    // ======================================

    const seenEvents = useRef<{
        engineId: string;
        ids: Set<string>;
    } | null>(null);

    const online =
        connection === "websocket"
        || connection === "rest";


    // ======================================
    // BROWSER PERMISSION SYNCHRONIZATION
    // ======================================

    useEffect(() => {

        let active = true;

        let permissionStatus: PermissionStatus | null = null;

        function refreshPermission() {

            if (active) {

                setBrowserPermission(
                    getBrowserPermission(),
                );
            }
        }

        refreshPermission();

        window.addEventListener(
            "focus",
            refreshPermission,
        );

        document.addEventListener(
            "visibilitychange",
            refreshPermission,
        );

        // Observe browser permission changes
        // when supported by the browser.

        if (
            "permissions" in navigator
            && getBrowserPermission() !== "unsupported"
        ) {

            void navigator.permissions
                .query({
                    name: "notifications",
                })
                .then((result) => {

                    if (!active) return;

                    permissionStatus = result;

                    permissionStatus.addEventListener(
                        "change",
                        refreshPermission,
                    );

                    refreshPermission();
                })
                .catch(() => {

                    // Focus and visibility listeners
                    // remain available as fallback.

                });
        }

        return () => {

            active = false;

            window.removeEventListener(
                "focus",
                refreshPermission,
            );

            document.removeEventListener(
                "visibilitychange",
                refreshPermission,
            );

            permissionStatus?.removeEventListener(
                "change",
                refreshPermission,
            );
        };

    }, []);


    // ======================================
    // NOTIFICATION STATUS
    // ======================================

    const notificationsEnabled =

        notificationPreferences?.desktop_enabled === true

        && browserPermission === "granted"

        && (
            notificationPreferences.warning_enabled
            || notificationPreferences.critical_enabled
        );

    const notificationStatus =

        !notificationPreferences

            ? "Preferences unavailable"

            : !notificationPreferences.desktop_enabled

                ? "Disabled"

                : (
                    !notificationPreferences.warning_enabled
                    && !notificationPreferences.critical_enabled
                )

                    ? "All severities muted"

                    : browserPermission === "unsupported"

                        ? "Browser not supported"

                        : browserPermission === "denied"

                            ? "Blocked by browser"

                            : browserPermission !== "granted"

                                ? "Browser permission required"

                                : !online

                                    ? "Waiting for connection"

                                    : "Enabled";


    // ======================================
    // PERSISTENT BROWSER NOTIFICATIONS
    // ======================================

    useEffect(() => {

        // Skip retained events following
        // an offline period.

        if (!online || !snapshot) {

            seenEvents.current = null;

            return;
        }

        const previous = seenEvents.current;

        const currentIds = new Set(
            snapshot.events.map(
                (event) => event.id,
            ),
        );

        // Always track events, including when
        // notifications are disabled.

        seenEvents.current = {
            engineId: snapshot.engine_id,
            ids: currentIds,
        };

        // Do not replay existing events
        // on initial load or backend restart.

        if (
            previous === null
            || previous.engineId !== snapshot.engine_id
        ) {
            return;
        }

        const newEvents = snapshot.events.filter(
            (event) =>

                !previous.ids.has(event.id)

                && (
                    event.kind === "opened"
                    || event.kind === "escalated"
                ),
        );

        // Use saved preferences rather than
        // unsaved Settings Panel draft values.

        if (

            !notificationPreferences?.desktop_enabled

            || newEvents.length === 0

            || getBrowserPermission() !== "granted"

        ) {
            return;
        }

        // Filter notification severity.

        const allowedEvents = newEvents.filter(
            (event) => {

                if (event.severity === "warning") {

                    return notificationPreferences.warning_enabled;
                }

                if (event.severity === "critical") {

                    return notificationPreferences.critical_enabled;
                }

                return false;
            },
        );

        if (allowedEvents.length === 0) {

            return;
        }

        // Prioritize critical events when
        // multiple alerts arrive together.

        const latest =

            allowedEvents.find(
                (event) => event.severity === "critical",
            )

            ?? allowedEvents[0];

        if (!latest) return;

        try {

            new Notification(

                allowedEvents.length > 1

                    ? `NETRADAR - ${allowedEvents.length} new alerts`

                    : `NETRADAR - ${latest.severity.toUpperCase()}`,

                {
                    body: `${latest.title}: ${latest.message}`,

                    tag: `netradar-${snapshot.engine_id}`,
                },
            );

            setNotificationMessage("");

        } catch {

            setNotificationMessage(
                "The browser could not display a notification.",
            );
        }

    }, [
        snapshot,
        online,
        notificationPreferences,
    ]);


    // ======================================
    // ALERT ACKNOWLEDGMENT
    // ======================================

    async function handleAcknowledge(
        alertId: string,
    ) {

        if (ackBusy !== null || !online) {

            return;
        }

        setAckBusy(alertId);

        setActionError("");

        try {

            await acknowledgeAlert(alertId);

        } catch {

            setActionError(
                "Unable to acknowledge this alert. " +
                "It may have ended or the backend may be unavailable.",
            );

        } finally {

            setAckBusy(null);
        }
    }


    // ======================================
    // DERIVED ANOMALY DATA
    // ======================================

    const summary = snapshot?.summary;

    const configuration = snapshot?.configuration;

    const adaptiveEnabled =
        configuration?.adaptive_enabled ?? true;

    const baseline =
        snapshot?.baseline[direction];

    const activeAlerts =
        snapshot?.active_alerts ?? [];

    const events =
        snapshot?.events ?? [];

    const filteredEvents = events.filter(
        (event) =>
            filter === "all"
            || event.severity === filter,
    );


    // ======================================
    // TRAFFIC CHART DATA
    // ======================================

    const chartData = (
        snapshot?.traffic_history[direction] ?? []
    ).map((point) => ({

        time: formatTime(point.timestamp),

        value: point.value,

        warning: point.warning,

        critical: point.critical,

        anomaly:

            point.level === "warning"
            || point.level === "critical"

                ? point.value

                : null,

    }));


    // ======================================
    // ENGINE CONNECTION STATUS
    // ======================================

    const engineLabel =

        !online

            ? connection === "connecting"

                ? "Connecting"

                : "Backend Offline"

            : snapshot

                ? ENGINE_LABELS[snapshot.status]

                : "Waiting for Data";

    const engineColor =

        online && snapshot?.status === "monitoring"

            ? "text-emerald-400"

            : "text-amber-400";


    // ======================================
    // MOST RECENT ANOMALY
    // ======================================

    const latestDetection = events.find(
        (event) =>

            event.kind === "opened"

            || event.kind === "escalated",
    );


    // ======================================
    // DASHBOARD RENDERING
    // ======================================

    return (

        <section className="min-w-0 space-y-5">

            {/* ==================================
                HEADER
            ================================== */}

            <div className={PANEL}>

                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

                    <div className="flex items-start gap-3">

                        <div className="shrink-0 rounded-xl border border-red-500/20 bg-red-500/10 p-3">

                            <ShieldAlert
                                size={25}
                                className="text-red-400"
                            />

                        </div>

                        <div className="min-w-0">

                            <h2 className="text-xl font-bold text-white sm:text-2xl">

                                Anomaly Alerts

                            </h2>

                            <p className="mt-1 text-sm text-slate-400">

                                Real-time network anomaly detection
                                and alert management.

                            </p>

                        </div>

                    </div>

                    {/* ENGINE CONNECTION */}

                    <div className="flex flex-wrap items-center gap-3">

                        <span className={`inline-flex items-center gap-2 text-xs ${engineColor}`}>

                            <span className="h-2 w-2 rounded-full bg-current" />

                            {engineLabel}

                        </span>

                        <span className="rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-400">

                            {connection === "websocket"

                                ? "WebSocket Live"

                                : connection === "rest"

                                    ? "REST Fallback"

                                    : "Not Connected"}

                        </span>

                    </div>

                </div>


                {/* ==================================
                    PERSISTENT NOTIFICATION STATUS
                ================================== */}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">

                    <div className="flex flex-wrap items-center gap-3">

                        <div className="flex items-center gap-2 text-xs text-slate-400">

                            <Bell size={16} />

                            Browser Notifications

                        </div>

                        <span
                            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
                                notificationsEnabled && online

                                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"

                                    : "border-slate-700 bg-slate-900 text-slate-400"
                            }`}
                        >

                            {notificationsEnabled && online

                                ? <Bell size={14} />

                                : <BellOff size={14} />}

                            {notificationStatus}

                        </span>

                    </div>

                    <a
                        href="#settings"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-400"
                    >

                        <Settings size={15} />

                        Manage Notifications

                    </a>

                </div>


                {/* SEVERITY PREFERENCES */}

                {notificationPreferences && (

                    <div className="mt-3 flex flex-wrap gap-2">

                        <span
                            className={`rounded-md border px-2.5 py-1 text-xs ${
                                notificationPreferences.desktop_enabled
                                && notificationPreferences.warning_enabled

                                    ? "border-amber-500/20 bg-amber-500/5 text-amber-400"

                                    : "border-slate-800 text-slate-600"
                            }`}
                        >

                            Warning preference: {

                                notificationPreferences.desktop_enabled
                                && notificationPreferences.warning_enabled

                                    ? "On"

                                    : "Off"

                            }

                        </span>

                        <span
                            className={`rounded-md border px-2.5 py-1 text-xs ${
                                notificationPreferences.desktop_enabled
                                && notificationPreferences.critical_enabled

                                    ? "border-red-500/20 bg-red-500/5 text-red-400"

                                    : "border-slate-800 text-slate-600"
                            }`}
                        >

                            Critical preference: {

                                notificationPreferences.desktop_enabled
                                && notificationPreferences.critical_enabled

                                    ? "On"

                                    : "Off"

                            }

                        </span>

                    </div>
                )}

                {notificationMessage && (

                    <p
                        role="status"
                        className="mt-3 text-xs text-slate-400"
                    >

                        {notificationMessage}

                    </p>

                )}

            </div>


            {/* ==================================
                CONNECTION STATE
            ================================== */}

            {!online && (

                <div
                    role="status"
                    className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-relaxed text-amber-300"
                >

                    Alert data is currently unavailable or stale.
                    NETRADAR will attempt to reconnect automatically.

                </div>

            )}

            {!snapshot && (

                <div className={`${PANEL} py-10 text-center text-sm text-slate-500`}>

                    Waiting for anomaly engine data...

                </div>

            )}


            {/* ==================================
                ANOMALY DASHBOARD
            ================================== */}

            {snapshot && (

                <>

                    {/* SUMMARY CARDS */}

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                        {[
                            {
                                label: "Active Alerts",
                                value: summary?.active,
                                color: "text-cyan-400",
                                icon: Bell,
                            },
                            {
                                label: "Critical",
                                value: summary?.critical,
                                color: "text-red-400",
                                icon: ShieldAlert,
                            },
                            {
                                label: "Warnings",
                                value: summary?.warnings,
                                color: "text-amber-400",
                                icon: AlertTriangle,
                            },
                            {
                                label: "Recent Recoveries",
                                value: summary?.recovered,
                                color: "text-emerald-400",
                                icon: CheckCircle2,
                            },
                        ].map((item) => {

                            const Icon = item.icon;

                            return (

                                <div
                                    key={item.label}
                                    className={PANEL}
                                >

                                    <div className="flex items-center justify-between gap-2">

                                        <p className="text-xs text-slate-400">

                                            {item.label}

                                        </p>

                                        <Icon
                                            size={18}
                                            className={item.color}
                                        />

                                    </div>

                                    <p className={`mt-4 text-2xl font-semibold tabular-nums sm:text-3xl ${item.color}`}>

                                        {item.value ?? "--"}

                                    </p>

                                </div>
                            );
                        })}

                    </div>


                    {/* ==================================
                        TELEMETRY FRESHNESS
                    ================================== */}

                    <div className={PANEL}>

                        <div className="flex items-center gap-2">

                            <Wifi
                                size={18}
                                className="text-cyan-400"
                            />

                            <h3 className="text-sm font-semibold text-slate-200">

                                Telemetry Source Status

                            </h3>

                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-3">

                            {Object.entries(snapshot.freshness).map(
                                ([name, item]) => (

                                    <div
                                        key={name}
                                        className="rounded-xl border border-slate-800 bg-[#080e19] p-3"
                                    >

                                        <p className="text-xs capitalize text-slate-400">

                                            {name}

                                        </p>

                                        <p
                                            className={`mt-2 text-sm font-medium ${
                                                online && item.fresh

                                                    ? "text-emerald-400"

                                                    : "text-amber-400"
                                            }`}
                                        >

                                            {online && item.fresh

                                                ? "Fresh"

                                                : "Unavailable / stale"}

                                        </p>

                                        <p className="mt-1 text-xs text-slate-500">

                                            Last sample age: {

                                                formatNumber(
                                                    item.age_seconds,
                                                    "s",
                                                )
                                            }

                                        </p>

                                    </div>
                                ),
                            )}

                        </div>

                    </div>


                    {/* ==================================
                        ANOMALY CONFIGURATION
                    ================================== */}

                    {configuration && (

                        <div className={PANEL}>

                            <div className="flex flex-wrap items-center justify-between gap-3">

                                <div className="flex items-center gap-2">

                                    <Settings
                                        size={18}
                                        className="text-cyan-400"
                                    />

                                    <h3 className="text-sm font-semibold text-slate-200">

                                        Active Anomaly Configuration

                                    </h3>

                                </div>

                                <a
                                    href="#settings"
                                    className="text-xs text-cyan-400 transition hover:text-cyan-300"
                                >

                                    Manage Settings

                                </a>

                            </div>

                            <div className="mt-4 grid gap-3 sm:grid-cols-3">

                                <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                                    <p className="text-xs text-slate-500">

                                        Adaptive Detection

                                    </p>

                                    <p
                                        className={`mt-2 text-lg font-semibold ${
                                            adaptiveEnabled

                                                ? "text-emerald-400"

                                                : "text-amber-400"
                                        }`}
                                    >

                                        {adaptiveEnabled

                                            ? "Enabled"

                                            : "Disabled"}

                                    </p>

                                </div>

                                <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                                    <p className="text-xs text-slate-500">

                                        Configured Warning Z-Score

                                    </p>

                                    <p className="mt-2 text-lg font-semibold text-amber-400">

                                        {formatNumber(
                                            configuration.warning_z_score,
                                            "σ",
                                        )}

                                    </p>

                                </div>

                                <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                                    <p className="text-xs text-slate-500">

                                        Configured Critical Z-Score

                                    </p>

                                    <p className="mt-2 text-lg font-semibold text-red-400">

                                        {formatNumber(
                                            configuration.critical_z_score,
                                            "σ",
                                        )}

                                    </p>

                                </div>

                            </div>

                            <p className="mt-3 text-xs leading-relaxed text-slate-500">

                                {online

                                    ? "Configuration reported by the anomaly engine."

                                    : "Last known configuration. Backend connection unavailable."}

                            </p>

                        </div>

                    )}


                    {/* ==================================
                        ADAPTIVE TRAFFIC BASELINE
                    ================================== */}

                    <div className={PANEL}>

                        <div className="flex flex-wrap items-center justify-between gap-3">

                            <div className="flex flex-wrap items-center gap-2">

                                <Activity
                                    size={19}
                                    className="text-cyan-400"
                                />

                                <h3 className="text-sm font-semibold text-slate-200">

                                    Adaptive Traffic Baseline

                                </h3>

                                {configuration && (

                                    <span
                                        className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${
                                            adaptiveEnabled

                                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"

                                                : "border-amber-500/20 bg-amber-500/10 text-amber-400"
                                        }`}
                                    >

                                        {adaptiveEnabled

                                            ? "Enabled"

                                            : "Disabled"}

                                    </span>

                                )}

                            </div>


                            {/* TRAFFIC DIRECTION */}

                            <div className="flex gap-1 rounded-lg border border-slate-800 bg-[#080e19] p-1">

                                {(["download", "upload"] as const).map(
                                    (item) => (

                                        <button
                                            key={item}
                                            type="button"
                                            aria-pressed={direction === item}
                                            onClick={() => setDirection(item)}
                                            className={`rounded-md px-3 py-2 text-xs capitalize ${
                                                direction === item

                                                    ? "bg-cyan-500/10 text-cyan-400"

                                                    : "text-slate-500 hover:text-slate-200"
                                            }`}
                                        >

                                            {item}

                                        </button>

                                    ),
                                )}

                            </div>

                        </div>


                        {/* ==================================
                            ADAPTIVE DETECTION DISABLED
                        ================================== */}

                        {!adaptiveEnabled && (

                            <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">

                                <ShieldAlert
                                    size={19}
                                    className="mt-0.5 shrink-0 text-amber-400"
                                />

                                <div>

                                    <p className="text-sm font-medium text-amber-300">

                                        Adaptive Detection Disabled

                                    </p>

                                    <p className="mt-2 text-xs leading-relaxed text-slate-400">

                                        Traffic measurements remain available,
                                        but new adaptive traffic spike alerts
                                        will not be generated.

                                        Static anomaly detection remains active.

                                    </p>

                                    <a
                                        href="#settings"
                                        className="mt-3 inline-block text-xs text-cyan-400 hover:text-cyan-300"
                                    >

                                        Manage Anomaly Settings

                                    </a>

                                </div>

                            </div>

                        )}


                        {/* ==================================
                            BASELINE WARM-UP
                        ================================== */}

                        {adaptiveEnabled
                            && baseline
                            && !baseline.ready
                            && (

                                <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">

                                    <div className="flex items-center justify-between gap-2 text-xs">

                                        <span className="text-cyan-400">

                                            Collecting baseline samples

                                        </span>

                                        <span className="text-slate-300">

                                            {baseline.sample_count}/
                                            {baseline.minimum_samples}

                                        </span>

                                    </div>

                                    <div
                                        role="progressbar"
                                        aria-label="Adaptive baseline warm-up"
                                        aria-valuemin={0}
                                        aria-valuemax={Math.max(
                                            1,
                                            baseline.minimum_samples,
                                        )}
                                        aria-valuenow={Math.min(
                                            baseline.sample_count,
                                            Math.max(
                                                1,
                                                baseline.minimum_samples,
                                            ),
                                        )}
                                        className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800"
                                    >

                                        <div
                                            className="h-full rounded-full bg-cyan-500 transition-all"
                                            style={{
                                                width: `${
                                                    Math.min(
                                                        100,
                                                        baseline.sample_count
                                                        / Math.max(
                                                            1,
                                                            baseline.minimum_samples,
                                                        )
                                                        * 100,
                                                    )
                                                }%`,
                                            }}
                                        />

                                    </div>

                                </div>

                            )}


                        {/* ==================================
                            BASELINE STATISTICS
                        ================================== */}

                        {adaptiveEnabled && (

                            <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">

                                {[
                                    {
                                        label: "Baseline Mean",

                                        value: formatNumber(
                                            baseline?.mean_mbps,
                                            "Mbps",
                                        ),
                                    },
                                    {
                                        label: "Z-Score",

                                        value: formatNumber(
                                            baseline?.z_score,
                                        ),
                                    },
                                    {
                                        label: "Warning Threshold",

                                        value: formatNumber(
                                            baseline?.warning_mbps,
                                            "Mbps",
                                        ),
                                    },
                                    {
                                        label: "Critical Threshold",

                                        value: formatNumber(
                                            baseline?.critical_mbps,
                                            "Mbps",
                                        ),
                                    },
                                ].map((item) => (

                                    <div
                                        key={item.label}
                                        className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-3"
                                    >

                                        <p className="text-xs text-slate-500">

                                            {item.label}

                                        </p>

                                        <p className="mt-2 break-words text-sm font-semibold text-slate-200 sm:text-lg">

                                            {item.value}

                                        </p>

                                    </div>
                                ))}

                            </div>

                        )}


                        {/* ==================================
                            TRAFFIC ANOMALY CHART
                        ================================== */}

                        {chartData.length > 0 ? (

                            <div className="mt-5 h-72 min-w-0 w-full">

                                <ResponsiveContainer
                                    width="100%"
                                    height="100%"
                                >

                                    <LineChart
                                        data={chartData}
                                        margin={{
                                            top: 12,
                                            right: 12,
                                            bottom: 8,
                                            left: 0,
                                        }}
                                    >

                                        <CartesianGrid
                                            stroke="#1e293b"
                                            strokeDasharray="4 4"
                                            vertical={false}
                                        />

                                        <XAxis
                                            dataKey="time"
                                            minTickGap={30}
                                            fontSize={10}
                                            stroke="#64748b"
                                            tickLine={false}
                                        />

                                        <YAxis
                                            domain={[0, "auto"]}
                                            unit=" Mbps"
                                            width={75}
                                            fontSize={10}
                                            stroke="#64748b"
                                            tickLine={false}
                                        />

                                        <Tooltip
                                            contentStyle={{
                                                backgroundColor: "#101827",
                                                border: "1px solid #334155",
                                                borderRadius: "10px",
                                                fontSize: "12px",
                                            }}
                                        />

                                        <Legend
                                            wrapperStyle={{
                                                fontSize: 11,
                                            }}
                                        />

                                        {/* RAW TRAFFIC */}

                                        <Line
                                            type="linear"
                                            dataKey="value"
                                            name="Traffic"
                                            stroke="#22d3ee"
                                            strokeWidth={2}
                                            dot={false}
                                            connectNulls={false}
                                            isAnimationActive={false}
                                        />

                                        {/* WARNING THRESHOLD */}

                                        <Line
                                            type="linear"
                                            dataKey="warning"
                                            name="Warning threshold"
                                            stroke="#f59e0b"
                                            strokeDasharray="5 4"
                                            dot={false}
                                            connectNulls={false}
                                            isAnimationActive={false}
                                        />

                                        {/* CRITICAL THRESHOLD */}

                                        <Line
                                            type="linear"
                                            dataKey="critical"
                                            name="Critical threshold"
                                            stroke="#ef4444"
                                            strokeDasharray="5 4"
                                            dot={false}
                                            connectNulls={false}
                                            isAnimationActive={false}
                                        />

                                        {/* ABNORMAL SAMPLES */}

                                        <Line
                                            dataKey="anomaly"
                                            name="Abnormal sample"
                                            stroke="transparent"
                                            dot={{
                                                r: 4,
                                                fill: "#f87171",
                                                stroke: "#f87171",
                                            }}
                                            legendType="circle"
                                            isAnimationActive={false}
                                            connectNulls={false}
                                        />

                                    </LineChart>

                                </ResponsiveContainer>

                            </div>

                        ) : (

                            <div className="mt-5 rounded-xl border border-dashed border-slate-700 p-10 text-center text-xs text-slate-500">

                                No traffic samples available.

                            </div>

                        )}

                        <p className="mt-3 text-xs leading-relaxed text-slate-500">

                            {adaptiveEnabled

                                ? "Abnormal points represent individual detector results. An active alert requires repeated violations."

                                : "Traffic monitoring continues while adaptive detection is disabled. Previously evaluated points and thresholds may remain visible in the chart."}

                        </p>

                    </div>


                    {/* ==================================
                        MOST RECENT DETECTION
                    ================================== */}

                    {latestDetection && (

                        <div className="rounded-xl border border-slate-800 bg-[#101827] p-4">

                            <div className="flex flex-wrap items-center justify-between gap-3">

                                <p className="text-xs text-slate-400">

                                    Most Recent Detection

                                </p>

                                <SeverityBadge
                                    severity={latestDetection.severity}
                                />

                            </div>

                            <p className="mt-3 text-sm font-medium text-slate-200">

                                {latestDetection.title}

                            </p>

                            <p className="mt-2 break-words text-xs text-slate-400">

                                {latestDetection.message}

                                {" | "}

                                {formatTime(
                                    latestDetection.timestamp,
                                )}

                            </p>

                        </div>

                    )}


                    {/* ==================================
                        ACTIVE ALERTS
                    ================================== */}

                    <div className={PANEL}>

                        <div className="flex items-center justify-between gap-2">

                            <h3 className="text-sm font-semibold text-slate-200">

                                Active Alerts

                            </h3>

                            <span className="text-xs text-slate-500">

                                {activeAlerts.length} active

                            </span>

                        </div>

                        {actionError && (

                            <p
                                role="alert"
                                className="mt-3 text-xs text-red-400"
                            >

                                {actionError}

                            </p>

                        )}


                        {/* EMPTY ALERT STATE */}

                        {activeAlerts.length === 0 ? (

                            <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-[#080e19] p-8 text-center">

                                <CheckCircle2
                                    size={28}
                                    className="mx-auto text-slate-500"
                                />

                                <p className="mt-3 text-sm text-slate-300">

                                    No Active Alerts

                                </p>

                                <p className="mt-2 text-xs text-slate-500">

                                    No confirmed violations are currently
                                    recorded.

                                    Check telemetry freshness and
                                    detection status.

                                </p>

                            </div>

                        ) : (

                            <div className="mt-4 space-y-3">

                                {activeAlerts.map((alert) => (

                                    <article
                                        key={alert.id}
                                        className="rounded-xl border border-slate-800 bg-[#080e19] p-4"
                                    >

                                        <div className="flex flex-wrap items-center justify-between gap-3">

                                            <h4 className="text-sm font-semibold text-slate-200">

                                                {alert.title}

                                            </h4>

                                            <SeverityBadge
                                                severity={alert.severity}
                                            />

                                        </div>

                                        <p className="mt-3 font-mono text-lg font-semibold text-cyan-300">

                                            {formatNumber(
                                                alert.value,
                                                alert.unit,
                                            )}

                                        </p>

                                        <p className="mt-2 break-words text-xs leading-relaxed text-slate-400">

                                            {alert.message}

                                        </p>

                                        <p className="mt-2 text-xs text-slate-500">

                                            Latest violation threshold: {

                                                formatNumber(
                                                    alert.threshold,
                                                    alert.unit,
                                                )
                                            }

                                        </p>

                                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">

                                            <div className="flex items-center gap-2 text-xs text-slate-500">

                                                <Clock size={13} />

                                                Opened: {

                                                    formatTime(
                                                        alert.opened_at,
                                                    )
                                                }

                                            </div>


                                            {/* ACKNOWLEDGMENT */}

                                            <button
                                                type="button"
                                                disabled={
                                                    !online
                                                    || alert.acknowledged_at !== null
                                                    || ackBusy !== null
                                                }
                                                onClick={() =>
                                                    void handleAcknowledge(
                                                        alert.id,
                                                    )
                                                }
                                                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-cyan-400 hover:border-cyan-500/40 disabled:cursor-not-allowed disabled:text-slate-600"
                                            >

                                                {alert.acknowledged_at

                                                    ? "Acknowledged"

                                                    : ackBusy === alert.id

                                                        ? "Updating..."

                                                        : "Acknowledge"}

                                            </button>

                                        </div>

                                    </article>
                                ))}

                            </div>

                        )}

                    </div>


                    {/* ==================================
                        ALERT EVENT FEED
                    ================================== */}

                    <div className={PANEL}>

                        <div className="flex flex-wrap items-center justify-between gap-3">

                            <div>

                                <h3 className="text-sm font-semibold text-slate-200">

                                    Alert Event Feed

                                </h3>

                                <p className="mt-1 text-xs text-slate-500">

                                    {filteredEvents.length}/{events.length}

                                    {" retained events"}

                                </p>

                            </div>


                            {/* SEVERITY FILTER */}

                            <select
                                aria-label="Filter alert severity"
                                value={filter}
                                onChange={(event) =>
                                    setFilter(
                                        event.target.value as
                                            "all" | EventSeverity,
                                    )
                                }
                                className="rounded-lg border border-slate-700 bg-[#080e19] px-3 py-2 text-xs text-slate-300"
                            >

                                <option value="all">

                                    All Events

                                </option>

                                <option value="critical">

                                    Critical

                                </option>

                                <option value="warning">

                                    Warning

                                </option>

                                <option value="info">

                                    Info

                                </option>

                            </select>

                        </div>


                        {/* EVENT LIST */}

                        <div className="mt-4 max-h-[560px] space-y-3 overflow-y-auto">

                            {filteredEvents.length === 0 ? (

                                <p className="py-8 text-center text-xs text-slate-500">

                                    No matching alert events.

                                </p>

                            ) : filteredEvents.map((event) => (

                                <article
                                    key={event.id}
                                    className="rounded-xl border border-slate-800 bg-[#080e19] p-3"
                                >

                                    <div className="flex flex-wrap items-center justify-between gap-2">

                                        <p className="text-sm font-medium text-slate-200">

                                            {event.title}

                                        </p>

                                        <SeverityBadge
                                            severity={event.severity}
                                        />

                                    </div>

                                    <p className="mt-2 break-words text-xs text-slate-400">

                                        {event.message}

                                    </p>

                                    <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">

                                        <span className="capitalize">

                                            {event.kind}

                                        </span>

                                        <span>

                                            {formatTime(
                                                event.timestamp,
                                            )}

                                        </span>

                                    </div>

                                </article>

                            ))}

                        </div>

                        <div className="mt-4 border-t border-slate-800 pt-3">

                            <a
                                href="#history"
                                className="text-xs text-cyan-400 transition hover:text-cyan-300"
                            >

                                View Historical Alerts & Reports

                            </a>

                        </div>

                    </div>


                    {/* ==================================
                        FOOTNOTE
                    ================================== */}

                    <footer className="rounded-xl border border-slate-800 bg-[#080e19] p-4 text-xs leading-relaxed text-slate-500">

                        <p>

                            Rule-based and statistical alerts indicate
                            unusual measurements, not confirmed cyberattacks.

                        </p>

                        <p className="mt-2">

                            Recent events are retained in memory.
                            Historical alert events are queued for local
                            SQLite storage and can be accessed through
                            History & Reports after successful persistence.

                        </p>

                        <p className="mt-2">

                            Desktop notifications depend on saved preferences,
                            browser permission, and an active dashboard session.

                        </p>

                        <p className="mt-2">

                            Last update: {

                                formatTime(snapshot.timestamp)

                            }

                        </p>

                    </footer>

                </>

            )}

        </section>

    );
}
