import { getHistoryStatus, maintainHistory } from "../services/historyApi";
import type { HistoryStatus } from "../services/historyApi";
import { useEffect, useState } from "react";

import {
  Activity,
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  Database,
  Gauge,
  LoaderCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  Undo2,
  Wifi,
} from "lucide-react";

import {
  useSharedSettings,
} from "../context/settingsContext";

import type {
  AppSettings,
  StaticThresholdKey,
  ThresholdPair,
} from "../services/settingsApi";

// ==========================================
// CONFIGURATION
// ==========================================

type SettingsTab =
  | "monitoring"
  | "anomaly"
  | "notifications"
  | "storage"
  | "appearance";

type BrowserPermission =
  | NotificationPermission
  | "unsupported";

const TABS = [
  {
    id: "monitoring",
    label: "Monitoring",
    icon: Activity,
  },
  {
    id: "anomaly",
    label: "Anomaly",
    icon: ShieldAlert,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: Bell,
  },
  {
    id: "storage",
    label: "Storage",
    icon: Database,
  },
  {
    id: "appearance",
    label: "Appearance",
    icon: Palette,
  },
] as const;

const STATIC_METRICS: Array<{
  key: StaticThresholdKey;
  title: string;
  description: string;
  unit: string;
  minimum: number;
  maximum: number;
  direction: "high" | "low";
}> = [
  {
    key: "internet_latency",
    title: "Internet Latency",
    description: "Round-trip time to internet target.",
    unit: "ms",
    minimum: 0,
    maximum: 5000,
    direction: "high",
  },
  {
    key: "gateway_latency",
    title: "Gateway Latency",
    description: "Round-trip time to local gateway.",
    unit: "ms",
    minimum: 0,
    maximum: 5000,
    direction: "high",
  },
  {
    key: "internet_jitter",
    title: "Internet Jitter",
    description: "Variation between latency measurements.",
    unit: "ms",
    minimum: 0,
    maximum: 5000,
    direction: "high",
  },
  {
    key: "packet_loss",
    title: "Packet Loss",
    description: "Percentage of unanswered ICMP packets.",
    unit: "%",
    minimum: 0,
    maximum: 100,
    direction: "high",
  },
  {
    key: "wifi_signal",
    title: "Wi-Fi Signal",
    description: "Received signal strength indicator.",
    unit: "dBm",
    minimum: -120,
    maximum: -1,
    direction: "low",
  },
];

const MONITORING_CONTROLS: Array<{
  key: keyof AppSettings["monitoring"];
  title: string;
  description: string;
  minimum: number;
  maximum: number;
}> = [
  {
    key: "traffic_interval_seconds",
    title: "Traffic Collection",
    description: "Delay between bandwidth measurements.",
    minimum: 1,
    maximum: 5,
  },
  {
    key: "wifi_interval_seconds",
    title: "Wi-Fi Collection",
    description: "Wireless connection information refresh interval.",
    minimum: 5,
    maximum: 15,
  },
  {
    key: "latency_interval_seconds",
    title: "Latency Collection",
    description: "Delay after gateway and internet measurements.",
    minimum: 10,
    maximum: 30,
  },
];

const PANEL =
  "rounded-2xl border border-slate-800 bg-slate-900/70 p-5";

const CONTROL =
  "rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 outline-none transition focus:border-cyan-500 disabled:opacity-50";

const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40";

// ==========================================
// FRONTEND VALIDATION
// ==========================================

function validNumber(
  value: number,
  minimum: number,
  maximum: number,
) {
  return (
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function validateSettings(
  settings: AppSettings,
): string[] {
  const errors: string[] = [];

  const { monitoring, anomaly } = settings;

  for (const item of MONITORING_CONTROLS) {
    const value = monitoring[item.key];

    if (
      !Number.isInteger(value) ||
      !validNumber(value, item.minimum, item.maximum)
    ) {
      errors.push(
        `${item.title} must be between ${item.minimum} and ${item.maximum} seconds.`,
      );
    }
  }

  for (const metric of STATIC_METRICS) {
    const pair = anomaly[metric.key];

    const validRange =
      validNumber(
        pair.warning,
        metric.minimum,
        metric.maximum,
      ) &&
      validNumber(
        pair.critical,
        metric.minimum,
        metric.maximum,
      );

    const validDirection =
      metric.direction === "high"
        ? pair.warning < pair.critical
        : pair.critical < pair.warning;

    if (!validRange || !validDirection) {
      errors.push(
        `${metric.title}: invalid warning or critical threshold.`,
      );
    }
  }

  if (
    !validNumber(anomaly.warning_z_score, 1, 10) ||
    !validNumber(anomaly.critical_z_score, 1, 20) ||
    anomaly.warning_z_score >= anomaly.critical_z_score
  ) {
    errors.push(
      "Critical Z-score must be greater than warning Z-score and both must be within their allowed ranges.",
    );
  }

  return errors;
}

// ==========================================
// BROWSER PERMISSION UTILITY
// ==========================================

function getBrowserPermission(): BrowserPermission {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !window.isSecureContext
  ) {
    return "unsupported";
  }

  return Notification.permission;
}

// ==========================================
// INTERVAL CONTROL
// ==========================================

interface IntervalControlProps {
  title: string;
  description: string;
  value: number;
  minimum: number;
  maximum: number;
  onChange: (value: number) => void;
}

function IntervalControl({
  title,
  description,
  value,
  minimum,
  maximum,
  onChange,
}: IntervalControlProps) {
  const options = Array.from(
    { length: maximum - minimum + 1 },
    (_, index) => minimum + index,
  );

  return (
    <label className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-sm font-medium text-slate-200">
          {title}
        </div>

        <div className="mt-1 text-xs leading-relaxed text-slate-500">
          {description}
        </div>
      </div>

      <select
        value={value}
        onChange={(event) =>
          onChange(Number(event.target.value))
        }
        className={`${CONTROL} min-w-32`}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option} {option === 1 ? "second" : "seconds"}
          </option>
        ))}
      </select>
    </label>
  );
}

// ==========================================
// NUMERIC CONTROL
// ==========================================

interface NumberControlProps {
  label: string;
  value: number;
  minimum: number;
  maximum: number;
  unit: string;
  onChange: (value: number) => void;
}

function NumberControl({
  label,
  value,
  minimum,
  maximum,
  unit,
  onChange,
}: NumberControlProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs text-slate-400">
        {label}
      </span>

      <div className="flex items-center gap-2">
        <input
          type="number"
          step="any"
          min={minimum}
          max={maximum}
          value={Number.isFinite(value) ? value : ""}
          onChange={(event) =>
            onChange(event.currentTarget.valueAsNumber)
          }
          className={`${CONTROL} min-w-0 w-full`}
        />

        <span className="w-9 shrink-0 text-xs text-slate-500">
          {unit}
        </span>
      </div>
    </label>
  );
}

// ==========================================
// THRESHOLD CONTROL
// ==========================================

interface ThresholdControlProps {
  metric: (typeof STATIC_METRICS)[number];
  value: ThresholdPair;
  onChange: (value: ThresholdPair) => void;
}

function ThresholdControl({
  metric,
  value,
  onChange,
}: ThresholdControlProps) {
  const valid =
    validNumber(
      value.warning,
      metric.minimum,
      metric.maximum,
    ) &&
    validNumber(
      value.critical,
      metric.minimum,
      metric.maximum,
    ) &&
    (metric.direction === "high"
      ? value.warning < value.critical
      : value.critical < value.warning);

  return (
    <div
      className={`rounded-xl border p-4 ${
        valid
          ? "border-slate-800 bg-slate-950/50"
          : "border-red-500/40 bg-red-500/5"
      }`}
    >
      <div className="text-sm font-medium text-slate-200">
        {metric.title}
      </div>

      <p className="mt-1 text-xs text-slate-500">
        {metric.description}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <NumberControl
          label="Warning threshold"
          value={value.warning}
          minimum={metric.minimum}
          maximum={metric.maximum}
          unit={metric.unit}
          onChange={(warning) =>
            onChange({ ...value, warning })
          }
        />

        <NumberControl
          label="Critical threshold"
          value={value.critical}
          minimum={metric.minimum}
          maximum={metric.maximum}
          unit={metric.unit}
          onChange={(critical) =>
            onChange({ ...value, critical })
          }
        />
      </div>

      {!valid && (
        <p className="mt-3 text-xs text-red-400">
          {metric.direction === "high"
            ? "Warning must be lower than critical."
            : "Critical must be more negative than warning."}
          {" "}Allowed range: {metric.minimum} to {metric.maximum}.
        </p>
      )}
    </div>
  );
}

// ==========================================
// TOGGLE CONTROL
// ==========================================

interface ToggleControlProps {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}

function ToggleControl({
  title,
  description,
  checked,
  disabled = false,
  onChange,
}: ToggleControlProps) {
  return (
    <label
      className={`flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4 ${
        disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-pointer"
      }`}
    >
      <div>
        <div className="text-sm font-medium text-slate-200">
          {title}
        </div>

        <div className="mt-1 text-xs leading-relaxed text-slate-500">
          {description}
        </div>
      </div>

      <div className="relative shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(event) =>
            onChange(event.target.checked)
          }
          className="peer sr-only"
        />

        <div className="h-6 w-11 rounded-full bg-slate-700 transition-colors peer-checked:bg-cyan-600 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-400 peer-disabled:opacity-50" />

        <div className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
      </div>
    </label>
  );
}

// ==========================================
// READ-ONLY INFORMATION
// ==========================================

function ReadOnlyRow({
  title,
  value,
}: {
  title: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
      <span className="text-sm text-slate-400">
        {title}
      </span>

      <span className="text-sm font-medium capitalize text-slate-200">
        {value}
      </span>
    </div>
  );
}

// ==========================================
// SETTINGS PANEL
// ==========================================

export default function SettingsPanel() {
  const [tab, setTab] =
    useState<SettingsTab>("monitoring");

  const [permission, setPermission] =
    useState<BrowserPermission>(getBrowserPermission);

  const [permissionNotice, setPermissionNotice] =
    useState("");

  const [permissionBusy, setPermissionBusy] =
    useState(false);

  // ========================================
  // SHARED SETTINGS CONTEXT
  // ========================================

  const {
    settings,
    draft,
    operation,
    busy,
    error,
    notice,
    dirty,
    updateDraft,
    reload,
    save,
    discard,
    reset,
  } = useSharedSettings();

  const [history, setHistory] = useState<HistoryStatus | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [historyNotice, setHistoryNotice] = useState("");
  const [maintaining, setMaintaining] = useState(false);

  useEffect(() => {
    if (tab !== "storage" || maintaining) return;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const status = await getHistoryStatus(controller.signal);
        if (!controller.signal.aborted) {
          setHistory(status);
          setHistoryError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setHistoryError("Storage status is unavailable.");
        }
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [tab, maintaining, settings?.storage.retention_days]);

  const runMaintenance = async (action: "cleanup" | "clear") => {
    const confirmed = window.confirm(action === "clear"
      ? "Permanently delete all stored telemetry and alert history? Live collection will continue."
      : "Permanently delete records older than the saved retention period?");
    if (!confirmed) return;
    setMaintaining(true);
    setHistoryNotice("");
    try {
      const result = await maintainHistory(action);
      setHistoryNotice(`Deleted ${result.deleted_records} stored records and discarded ${result.discarded_queued_records ?? 0} queued records.`);
    } catch (error) {
      setHistoryNotice(error instanceof Error ? error.message : "Maintenance failed.");
    } finally {
      setMaintaining(false);
    }
  };

  const validationErrors = draft
    ? validateSettings(draft)
    : [];

  // ========================================
  // BROWSER PERMISSION MONITORING
  // ========================================

  useEffect(() => {
    const refreshPermission = () => {
      setPermission(getBrowserPermission());
    };

    window.addEventListener(
      "focus",
      refreshPermission,
    );

    document.addEventListener(
      "visibilitychange",
      refreshPermission,
    );

    return () => {
      window.removeEventListener(
        "focus",
        refreshPermission,
      );

      document.removeEventListener(
        "visibilitychange",
        refreshPermission,
      );
    };
  }, []);

  // ========================================
  // SAVED NOTIFICATION STATUS
  // ========================================

  const savedPreferences =
    settings?.notifications;

  const notificationsActive =
    savedPreferences?.desktop_enabled === true &&
    (
      savedPreferences.warning_enabled ||
      savedPreferences.critical_enabled
    ) &&
    permission === "granted";

  const notificationStatus = !savedPreferences
    ? "Preferences unavailable"
    : !savedPreferences.desktop_enabled
      ? "Disabled"
      : !savedPreferences.warning_enabled &&
          !savedPreferences.critical_enabled
        ? "All severities muted"
        : permission === "unsupported"
          ? "Browser not supported"
          : permission === "denied"
            ? "Blocked by browser"
            : permission !== "granted"
              ? "Browser permission required"
              : "Enabled";

  // ========================================
  // UPDATE MONITORING
  // ========================================

  const updateMonitoring = (
    key: keyof AppSettings["monitoring"],
    value: number,
  ) => {
    updateDraft((previous) => ({
      ...previous,
      monitoring: {
        ...previous.monitoring,
        [key]: value,
      },
    }));
  };

  // ========================================
  // UPDATE STATIC THRESHOLDS
  // ========================================

  const updateThreshold = (
    key: StaticThresholdKey,
    value: ThresholdPair,
  ) => {
    updateDraft((previous) => ({
      ...previous,
      anomaly: {
        ...previous.anomaly,
        [key]: value,
      },
    }));
  };

  // ========================================
  // UPDATE NOTIFICATION PREFERENCES
  // ========================================

  const updateNotifications = (
    key: keyof AppSettings["notifications"],
    value: boolean,
  ) => {
    updateDraft((previous) => ({
      ...previous,
      notifications: {
        ...previous.notifications,
        [key]: value,
      },
    }));
  };

  // ========================================
  // REQUEST BROWSER PERMISSION
  // ========================================

  const requestNotificationPermission = async () => {
    if (permissionBusy) return;

    const currentPermission =
      getBrowserPermission();

    setPermission(currentPermission);
    setPermissionNotice("");

    if (currentPermission === "unsupported") {
      setPermissionNotice(
        "Notifications are not supported in this browser context.",
      );

      return;
    }

    if (currentPermission === "granted") {
      setPermissionNotice(
        "Browser notification permission is already granted.",
      );

      return;
    }

    if (currentPermission === "denied") {
      setPermissionNotice(
        "Notifications are blocked. Allow notifications in your browser site permissions.",
      );

      return;
    }

    setPermissionBusy(true);

    try {
      const result =
        await Notification.requestPermission();

      setPermission(result);

      setPermissionNotice(
        result === "granted"
          ? "Browser notification permission granted."
          : result === "denied"
            ? "Notifications are blocked by the browser."
            : "Notification permission has not been granted.",
      );
    } catch {
      setPermissionNotice(
        "Unable to request notification permission.",
      );
    } finally {
      setPermissionBusy(false);
    }
  };

  // ========================================
  // CONFIRMED RESET
  // ========================================

  const handleReset = async () => {
    const confirmed = window.confirm(
      "Restore all application settings to their defaults? " +
      "Unsaved changes will be discarded. Changing anomaly " +
      "thresholds may close active alerts and reset baselines.",
    );

    if (confirmed) {
      await reset();
    }
  };

  // ========================================
  // CONFIRMED RELOAD
  // ========================================

  const handleReload = async () => {
    if (
      dirty &&
      !window.confirm(
        "Discard unsaved changes and reload settings?",
      )
    ) {
      return;
    }

    setPermission(getBrowserPermission());

    await reload();
  };

  // ========================================
  // SETTINGS DASHBOARD
  // ========================================

  return (
    <div className="space-y-5 text-slate-200">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">

          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">
            <Settings className="h-6 w-6 text-cyan-400" />
          </div>

          <div>
            <h2 className="text-xl font-semibold text-white">
              Application Settings
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Customize your NETRADAR monitoring experience.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReload()}
          className={SECONDARY_BUTTON}
        >
          <RefreshCw
            className={`h-4 w-4 ${
              operation === "loading"
                ? "animate-spin"
                : ""
            }`}
          />

          Refresh
        </button>
      </div>

      {/* REQUEST ERROR */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

          {error}
        </div>
      )}

      {/* SUCCESS MESSAGE */}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />

          {notice}
        </div>
      )}

      {/* LOADING STATE */}

      {!draft && busy && (
        <div className={`${PANEL} flex min-h-52 items-center justify-center gap-3`}>
          <LoaderCircle className="h-5 w-5 animate-spin text-cyan-400" />

          <span className="text-sm text-slate-400">
            Loading application settings...
          </span>
        </div>
      )}

      {!draft && !busy && (
        <div className={PANEL}>
          <p className="text-sm text-slate-400">
            Settings are unavailable. Make sure the NETRADAR
            backend is running, then click Refresh.
          </p>
        </div>
      )}

      {draft && (
        <>

          {/* SETTINGS NAVIGATION */}

          <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-2">
            {TABS.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition ${
                    tab === item.id
                      ? "bg-cyan-500/10 text-cyan-400"
                      : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />

                  {item.label}
                </button>
              );
            })}
          </div>

          <fieldset
            disabled={busy}
            className="min-w-0 space-y-5"
          >

            {/* MONITORING SETTINGS */}

            {tab === "monitoring" && (
              <div className={`${PANEL} space-y-5`}>

                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-cyan-400" />

                  <h3 className="font-semibold text-white">
                    Monitoring Intervals
                  </h3>
                </div>

                <p className="text-sm leading-relaxed text-slate-500">
                  Configure how frequently telemetry collectors
                  update network measurements.
                </p>

                {MONITORING_CONTROLS.map((item) => (
                  <IntervalControl
                    key={item.key}
                    title={item.title}
                    description={item.description}
                    value={draft.monitoring[item.key]}
                    minimum={item.minimum}
                    maximum={item.maximum}
                    onChange={(value) =>
                      updateMonitoring(item.key, value)
                    }
                  />
                ))}

                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: "Traffic",
                      value: draft.monitoring.traffic_interval_seconds,
                      icon: Activity,
                    },
                    {
                      label: "Wi-Fi",
                      value: draft.monitoring.wifi_interval_seconds,
                      icon: Wifi,
                    },
                    {
                      label: "Latency",
                      value: draft.monitoring.latency_interval_seconds,
                      icon: Gauge,
                    },
                  ].map((item) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.label}
                        className="rounded-xl border border-slate-800 bg-slate-950 p-4"
                      >
                        <Icon className="mb-3 h-5 w-5 text-cyan-400" />

                        <div className="text-xs text-slate-500">
                          {item.label}
                        </div>

                        <div className="mt-1 text-2xl font-semibold text-white">
                          {item.value}s
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs leading-relaxed text-slate-500">
                  Longer intervals may reduce collection overhead,
                  but increase anomaly detection response time.
                  Actual sampling includes collector execution time.
                </p>

              </div>
            )}

            {/* ANOMALY SETTINGS */}

            {tab === "anomaly" && (
              <>
                <div className={`${PANEL} space-y-4`}>

                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-cyan-400" />

                    <h3 className="font-semibold text-white">
                      Static Anomaly Thresholds
                    </h3>
                  </div>

                  <p className="text-sm text-slate-500">
                    Configure warning and critical limits for network quality.
                  </p>

                  <div className="grid gap-4 xl:grid-cols-2">
                    {STATIC_METRICS.map((metric) => (
                      <ThresholdControl
                        key={metric.key}
                        metric={metric}
                        value={draft.anomaly[metric.key]}
                        onChange={(value) =>
                          updateThreshold(metric.key, value)
                        }
                      />
                    ))}
                  </div>

                </div>

                <div className={`${PANEL} space-y-4`}>

                  <h3 className="font-semibold text-white">
                    Adaptive Traffic Detection
                  </h3>

                  <ToggleControl
                    title="Enable Adaptive Detection"
                    description="Identify abnormal download and upload traffic."
                    checked={draft.anomaly.adaptive_enabled}
                    onChange={(adaptive_enabled) =>
                      updateDraft((previous) => ({
                        ...previous,
                        anomaly: {
                          ...previous.anomaly,
                          adaptive_enabled,
                        },
                      }))
                    }
                  />

                  <div className="grid gap-4 sm:grid-cols-2">

                    <NumberControl
                      label="Warning Z-Score"
                      value={draft.anomaly.warning_z_score}
                      minimum={1}
                      maximum={10}
                      unit="σ"
                      onChange={(warning_z_score) =>
                        updateDraft((previous) => ({
                          ...previous,
                          anomaly: {
                            ...previous.anomaly,
                            warning_z_score,
                          },
                        }))
                      }
                    />

                    <NumberControl
                      label="Critical Z-Score"
                      value={draft.anomaly.critical_z_score}
                      minimum={1}
                      maximum={20}
                      unit="σ"
                      onChange={(critical_z_score) =>
                        updateDraft((previous) => ({
                          ...previous,
                          anomaly: {
                            ...previous.anomaly,
                            critical_z_score,
                          },
                        }))
                      }
                    />

                  </div>

                  <p className="text-xs leading-relaxed text-amber-300/80">
                    Changing anomaly thresholds may close affected
                    alerts. Changing the traffic interval or adaptive
                    detection state resets the adaptive baseline.
                  </p>

                </div>
              </>
            )}

            {/* ==================================
                NOTIFICATION SETTINGS
            ================================== */}

            {tab === "notifications" && (
              <>

                {/* NOTIFICATION PREFERENCES */}

                <div className={`${PANEL} space-y-4`}>

                  <div className="flex items-center gap-2">
                    <Bell className="h-5 w-5 text-cyan-400" />

                    <h3 className="font-semibold text-white">
                      Notification Preferences
                    </h3>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-500">
                    Configure desktop notifications for network
                    anomaly events and severity escalations.
                  </p>

                  <ToggleControl
                    title="Enable Desktop Notifications"
                    description="Receive browser notifications for newly detected anomalies."
                    checked={draft.notifications.desktop_enabled}
                    onChange={(value) =>
                      updateNotifications(
                        "desktop_enabled",
                        value,
                      )
                    }
                  />

                  <ToggleControl
                    title="Warning Notifications"
                    description="Receive notifications for warning alerts."
                    checked={draft.notifications.warning_enabled}
                    disabled={!draft.notifications.desktop_enabled}
                    onChange={(value) =>
                      updateNotifications(
                        "warning_enabled",
                        value,
                      )
                    }
                  />

                  <ToggleControl
                    title="Critical Notifications"
                    description="Receive critical alerts and severity escalations."
                    checked={draft.notifications.critical_enabled}
                    disabled={!draft.notifications.desktop_enabled}
                    onChange={(value) =>
                      updateNotifications(
                        "critical_enabled",
                        value,
                      )
                    }
                  />

                  {draft.notifications.desktop_enabled &&
                    !draft.notifications.warning_enabled &&
                    !draft.notifications.critical_enabled && (
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-amber-300">
                        All alert severities are muted.
                        No desktop alerts will be delivered.
                      </div>
                    )}

                </div>

                {/* BROWSER PERMISSION */}

                <div className={`${PANEL} space-y-4`}>

                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-cyan-400" />

                    <h3 className="font-semibold text-white">
                      Browser Permission
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">

                    <span className="text-sm text-slate-400">
                      Permission Status
                    </span>

                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-medium capitalize ${
                        permission === "granted"
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                          : permission === "denied"
                            ? "border-red-500/20 bg-red-500/10 text-red-400"
                            : "border-amber-500/20 bg-amber-500/10 text-amber-400"
                      }`}
                    >
                      {permission === "default"
                        ? "Not requested"
                        : permission}
                    </span>

                  </div>

                  <button
                    type="button"
                    disabled={
                      permissionBusy ||
                      permission === "unsupported" ||
                      permission === "granted"
                    }
                    onClick={() =>
                      void requestNotificationPermission()
                    }
                    className={SECONDARY_BUTTON}
                  >
                    {permissionBusy ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : permission === "granted" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}

                    {permissionBusy
                      ? "Requesting..."
                      : permission === "granted"
                        ? "Permission Granted"
                        : "Request Browser Permission"}
                  </button>

                  {permission === "denied" && (
                    <p className="text-xs leading-relaxed text-amber-300">
                      Notifications are blocked. Open your browser
                      site permissions and allow notifications
                      for NETRADAR.
                    </p>
                  )}

                  {permission === "unsupported" && (
                    <p className="text-xs leading-relaxed text-amber-300">
                      This browser context does not support
                      desktop notifications.
                    </p>
                  )}

                  {permissionNotice && (
                    <p
                      role="status"
                      className="text-xs leading-relaxed text-slate-400"
                    >
                      {permissionNotice}
                    </p>
                  )}

                </div>

                {/* SAVED NOTIFICATION STATUS */}

                <div className={`${PANEL} space-y-4`}>

                  <h3 className="font-semibold text-white">
                    Saved Notification Configuration
                  </h3>

                  <div
                    className={`flex items-center gap-3 rounded-xl border p-4 ${
                      notificationsActive
                        ? "border-emerald-500/20 bg-emerald-500/5"
                        : "border-slate-800 bg-slate-950/50"
                    }`}
                  >
                    {notificationsActive ? (
                      <Bell className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <BellOff className="h-5 w-5 text-slate-500" />
                    )}

                    <div>
                      <p
                        className={`text-sm font-medium ${
                          notificationsActive
                            ? "text-emerald-400"
                            : "text-slate-300"
                        }`}
                      >
                        {notificationStatus}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Based on saved preferences and browser permission.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">

                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                      <p className="text-xs text-slate-500">
                        Warning Delivery
                      </p>

                      <p
                        className={`mt-2 text-sm font-medium ${
                          notificationsActive &&
                          savedPreferences?.warning_enabled
                            ? "text-amber-400"
                            : "text-slate-500"
                        }`}
                      >
                        {notificationsActive &&
                        savedPreferences?.warning_enabled
                          ? "Allowed"
                          : "Muted"}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                      <p className="text-xs text-slate-500">
                        Critical Delivery
                      </p>

                      <p
                        className={`mt-2 text-sm font-medium ${
                          notificationsActive &&
                          savedPreferences?.critical_enabled
                            ? "text-red-400"
                            : "text-slate-500"
                        }`}
                      >
                        {notificationsActive &&
                        savedPreferences?.critical_enabled
                          ? "Allowed"
                          : "Muted"}
                      </p>
                    </div>

                  </div>

                  <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                    <p className="text-xs leading-relaxed text-slate-400">
                      Preference changes take effect after clicking
                      Save Changes. Desktop notifications require
                      browser permission and an open NETRADAR dashboard.
                      Previously received alerts will not be replayed.
                    </p>
                  </div>

                </div>

              </>
            )}

            {/* STORAGE SETTINGS */}

            {tab === "storage" && (
              <div className={`${PANEL} space-y-4`}>

                <div className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-cyan-400" />

                  <h3 className="font-semibold text-white">
                    Historical Data Storage
                  </h3>
                </div>

                <label className="flex flex-wrap items-center justify-between gap-3">
                  <span>Retention period</span>
                  <select
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                    value={draft.storage.retention_days}
                    onChange={(event) => {
                      const days = Number(event.target.value);
                      if (days === 7 || days === 14 || days === 30) {
                        updateDraft((previous) => ({
                          ...previous, storage: { ...previous.storage, retention_days: days },
                        }));
                      }
                    }}
                  >
                    {[7, 14, 30].map((days) => <option key={days} value={days}>{days} days</option>)}
                  </select>
                </label>
                <ReadOnlyRow title="Saved retention" value={settings ? `${settings.storage.retention_days} days` : "Unavailable"} />
                <ReadOnlyRow title="Database status" value={history?.database.status ?? "Unavailable"} />
                <ReadOnlyRow title="Storage worker" value={history?.storage.status ?? "Unavailable"} />
                <ReadOnlyRow title="Database size" value={history?.database.database_size_bytes !== undefined
                  ? `${history.database.database_size_bytes.toLocaleString()} bytes` : "Unavailable"} />
                <ReadOnlyRow title="Stored records" value={history?.records
                  ? Object.values(history.records).reduce((sum, count) => sum + count, 0).toLocaleString()
                  : "Unavailable"} />
                <ReadOnlyRow title="Write queue" value={history
                  ? `${history.storage.queue_size} / ${history.storage.queue_capacity}` : "Unavailable"} />
                <p className="text-sm text-slate-400">
                  NETRADAR stores telemetry and alert history on this device. Exported files are managed separately.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className="rounded-lg border border-slate-700 px-4 py-2 disabled:opacity-50"
                    disabled={maintaining || !!historyError || history?.database.status !== "ready"}
                    onClick={() => void runMaintenance("cleanup")}>Clean expired records</button>
                  <button type="button" className="rounded-lg border border-red-500 px-4 py-2 disabled:opacity-50"
                    disabled={maintaining || !!historyError || history?.database.status !== "ready"}
                    onClick={() => void runMaintenance("clear")}>Clear all history</button>
                </div>
                {historyError && <p role="alert">{historyError}</p>}
                {historyNotice && <p role="status">{historyNotice}</p>}
              </div>
            )}

            {/* APPEARANCE SETTINGS */}

            {tab === "appearance" && (
              <div className={`${PANEL} space-y-4`}>

                <div className="flex items-center gap-2">
                  <Palette className="h-5 w-5 text-cyan-400" />

                  <h3 className="font-semibold text-white">
                    Appearance Preferences
                  </h3>
                </div>

                <label className="flex flex-wrap items-center justify-between gap-3">
                  <span>Theme</span>
                  <select className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                    value={draft.appearance.theme}
                    onChange={(event) => {
                      const theme = event.target.value;
                      if (theme === "dark" || theme === "light" || theme === "system") {
                        updateDraft((previous) => ({ ...previous, appearance: { theme } }));
                      }
                    }}>
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                    <option value="system">System</option>
                  </select>
                </label>
              </div>
            )}

          </fieldset>

          {/* VALIDATION ERRORS */}

          {validationErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/20 bg-red-500/5 p-4"
            >

              <div className="flex items-center gap-2 text-sm font-medium text-red-400">
                <AlertCircle className="h-4 w-4" />

                Invalid configuration
              </div>

              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-300">
                {validationErrors.map((message) => (
                  <li key={message}>
                    {message}
                  </li>
                ))}
              </ul>

            </div>
          )}

          {/* SETTINGS ACTIONS */}

          <div className={`${PANEL} flex flex-wrap items-center justify-between gap-4`}>

            <div>
              <div
                className={`text-sm font-medium ${
                  dirty
                    ? "text-amber-400"
                    : "text-emerald-400"
                }`}
              >
                {dirty
                  ? "Unsaved changes"
                  : "No unsaved changes"}
              </div>

              <p className="mt-1 text-xs text-slate-500">
                Configuration is stored locally on your device.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReset()}
                className={SECONDARY_BUTTON}
              >
                <RotateCcw className="h-4 w-4" />

                Reset Defaults
              </button>

              <button
                type="button"
                disabled={busy || !dirty}
                onClick={discard}
                className={SECONDARY_BUTTON}
              >
                <Undo2 className="h-4 w-4" />

                Discard
              </button>

              <button
                type="button"
                disabled={
                  busy ||
                  !dirty ||
                  validationErrors.length > 0
                }
                onClick={() => {
                  const reducing = settings && draft.storage.retention_days < settings.storage.retention_days;
                  if (!reducing || window.confirm("Shorten retention? Older records will be permanently deleted.")) {
                    void save(Boolean(reducing));
                  }
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {operation === "saving" ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}

                {operation === "saving"
                  ? "Saving..."
                  : "Save Changes"}
              </button>

            </div>

          </div>

        </>
      )}

    </div>
  );
}
