const BASE_URL = "http://127.0.0.1:8000/api/settings";

// ==========================================
// SETTINGS TYPES
// ==========================================

export interface MonitoringSettings {
  traffic_interval_seconds: number;
  wifi_interval_seconds: number;
  latency_interval_seconds: number;
}

export interface ThresholdPair {
  warning: number;
  critical: number;
}

export type StaticThresholdKey =
  | "internet_latency"
  | "gateway_latency"
  | "internet_jitter"
  | "packet_loss"
  | "wifi_signal";

export interface AnomalySettings {
  internet_latency: ThresholdPair;
  gateway_latency: ThresholdPair;
  internet_jitter: ThresholdPair;
  packet_loss: ThresholdPair;
  wifi_signal: ThresholdPair;

  adaptive_enabled: boolean;
  warning_z_score: number;
  critical_z_score: number;
}

export interface NotificationSettings {
  desktop_enabled: boolean;
  warning_enabled: boolean;
  critical_enabled: boolean;
}

export interface StorageSettings {
  retention_days: 7 | 14 | 30;
}

export interface AppearanceSettings {
  theme: "dark" | "light" | "system";
}

export interface AppSettings {
  schema_version: 1;
  monitoring: MonitoringSettings;
  anomaly: AnomalySettings;
  notifications: NotificationSettings;
  storage: StorageSettings;
  appearance: AppearanceSettings;
}

// ==========================================
// API ERROR HANDLING
// ==========================================

interface ErrorDetail {
  loc?: Array<string | number>;
  msg?: string;
}

async function readError(response: Response): Promise<string> {
  try {
    const data = await response.json();

    if (typeof data.detail === "string") {
      return data.detail;
    }

    if (Array.isArray(data.detail)) {
      const details = data.detail as ErrorDetail[];

      return details
        .map((item) => {
          const location = item.loc?.join(".") ?? "Settings";
          return `${location}: ${item.msg ?? "Invalid value"}`;
        })
        .join("; ");
    }
  } catch {
    // Fall back to the HTTP status.
  }

  return `Settings request failed (${response.status}).`;
}

// ==========================================
// COMMON API REQUEST
// ==========================================

async function requestSettings(
  path = "",
  method: "GET" | "POST" = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<AppSettings> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    headers["X-NETRADAR-Settings"] = "1";
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    credentials: "omit",
    signal,
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return (await response.json()) as AppSettings;
}

// ==========================================
// GET CURRENT SETTINGS
// ==========================================

export function getSettings(signal?: AbortSignal) {
  return requestSettings("", "GET", undefined, signal);
}

// ==========================================
// GET DEFAULT SETTINGS
// ==========================================

export function getDefaultSettings(signal?: AbortSignal) {
  return requestSettings("/defaults", "GET", undefined, signal);
}

// ==========================================
// SAVE SETTINGS
// ==========================================

export function saveSettings(
  settings: AppSettings,
  confirmRetentionReduction = false,
  signal?: AbortSignal,
) {
  return requestSettings(
    "",
    "POST",
    {
      settings,
      confirm_retention_reduction: confirmRetentionReduction,
    },
    signal,
  );
}

// ==========================================
// RESET SETTINGS
// ==========================================

export function resetSettings(signal?: AbortSignal) {
  return requestSettings(
    "/reset",
    "POST",
    {
      confirmed: true,
    },
    signal,
  );
}
