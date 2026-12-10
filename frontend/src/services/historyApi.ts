const BASE_URL = "http://127.0.0.1:8000/api/history";


// ==========================================
// HISTORY TYPES
// ==========================================

export type HistorySource =
  | "traffic"
  | "latency"
  | "wifi";

export type AlertSeverity =
  | "warning"
  | "critical"
  | "info";

export type AlertKind =
  | "opened"
  | "escalated"
  | "acknowledged"
  | "recovered"
  | "closed";

export interface HistoryRange {
  start: string;
  end: string;
}

export interface HistoryRangeResult
  extends HistoryRange {
  duration_seconds: number;
}


// ==========================================
// DATABASE STATUS
// ==========================================

export interface HistoryStatus {
  status: string;

  database: {
    status: string;
    engine?: string;
    schema_version?: number;
    journal_mode?: string;
    database_size_bytes?: number;
    tables?: string[];
  };

  storage: {
    status: string;
    queue_size: number;
    queue_capacity: number;
    accepted_records: number;
    written_records: number;
    duplicate_records: number;
    dropped_records: number;
    pruned_records: number;
    retention_days: number;
    last_error: string | null;
  };

  records: {
    traffic_samples: number;
    latency_samples: number;
    wifi_samples: number;
    alert_events: number;
  } | null;
}


// ==========================================
// HISTORICAL SERIES
// ==========================================

export type HistoryMetric =
  | "download_mbps"
  | "upload_mbps"
  | "gateway_rtt_ms"
  | "internet_rtt_ms"
  | "gateway_jitter_ms"
  | "internet_jitter_ms"
  | "gateway_packet_loss_percent"
  | "packet_loss_percent"
  | "rssi_dbm"
  | "signal_percent"
  | "connected_sample_ratio";

export interface HistoryPoint {
  timestamp: string;
  bucket_end: string;

  sample_count: number;
  session_count: number;
  session_id: string | null;

  first_sample_at: string | null;
  last_sample_at: string | null;

  download_mbps?: number | null;
  upload_mbps?: number | null;

  gateway_rtt_ms?: number | null;
  internet_rtt_ms?: number | null;

  gateway_jitter_ms?: number | null;
  internet_jitter_ms?: number | null;

  gateway_packet_loss_percent?: number | null;
  packet_loss_percent?: number | null;

  rssi_dbm?: number | null;
  signal_percent?: number | null;

  connected_sample_ratio?: number | null;
  connected_known_count?: number;
}

export interface HistorySeries {
  source: HistorySource;
  mode: "bucket";

  range: HistoryRangeResult;

  aggregation: string;

  bucket_seconds: number;

  count: number;
  sample_count: number;

  points: HistoryPoint[];
}


// ==========================================
// PERFORMANCE STATISTICS
// ==========================================

export interface MetricStatistics {
  count: number;
  average: number | null;
  minimum: number | null;
  maximum: number | null;
  p95: number | null;
}

export interface HistorySummary {
  range: HistoryRangeResult;

  sample_counts: {
    traffic: number;
    latency: number;
    wifi: number;
  };

  traffic: {
    download_mbps: MetricStatistics;
    upload_mbps: MetricStatistics;
  };

  latency: {
    gateway_rtt_ms: MetricStatistics;
    internet_rtt_ms: MetricStatistics;
    gateway_jitter_ms: MetricStatistics;
    internet_jitter_ms: MetricStatistics;
    gateway_packet_loss_percent: MetricStatistics;
    packet_loss_percent: MetricStatistics;
  };

  wifi: {
    rssi_dbm: MetricStatistics;
    signal_percent: MetricStatistics;

    connection_samples: {
      connected: number;
      disconnected: number;
      unknown: number;
    };

    connected_sample_percent: number | null;
  };

  alerts: {
    total_events: number;
    unique_alerts: number;
    opened: number;
    opened_warning: number;
    opened_critical: number;
    escalated: number;
    acknowledged: number;
    recovered: number;
    closed: number;
  };

  methodology: Record<string, string>;
}


// ==========================================
// ALERT HISTORY
// ==========================================

export interface HistoricalAlertEvent {
  event_id: string;
  alert_id: string;
  session_id: string;

  occurred_at: string;

  kind: AlertKind;
  severity: AlertSeverity;

  rule_key: string;
  title: string;
  message: string;

  value: number | null;
  unit: string | null;
}

export interface HistoricalAlerts {
  range: HistoryRangeResult;

  filters: {
    severity: AlertSeverity | null;
    kind: AlertKind | null;
  };

  count: number;
  limit: number;
  offset: number;

  has_more: boolean;
  next_offset: number | null;

  items: HistoricalAlertEvent[];
}


// ==========================================
// HTTP CLIENT
// ==========================================

async function requestHistory<T>(
  path: string,
  params?: URLSearchParams,
  signal?: AbortSignal,
): Promise<T> {

  const query = params?.toString();

  const url = `${BASE_URL}${path}${
    query ? `?${query}` : ""
  }`;

  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    signal,
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {

    const body = await response
      .json()
      .catch(() => null);

    const message =
      typeof body?.detail === "string"
        ? body.detail
        : `History request failed: HTTP ${response.status}`;

    throw new Error(message);
  }

  return response.json() as Promise<T>;
}


// ==========================================
// QUERY PARAMETERS
// ==========================================

function rangeParams(range: HistoryRange) {

  return new URLSearchParams({
    start: range.start,
    end: range.end,
  });
}


// ==========================================
// DATABASE STATUS
// ==========================================

export function getHistoryStatus(
  signal?: AbortSignal,
) {

  return requestHistory<HistoryStatus>(
    "/status",
    undefined,
    signal,
  );
}


// ==========================================
// HISTORICAL TELEMETRY
// ==========================================

export function getHistorySeries(
  source: HistorySource,
  range: HistoryRange,
  signal?: AbortSignal,
  maxPoints = 300,
) {

  const params = rangeParams(range);

  params.set("mode", "bucket");

  params.set(
    "max_points",
    String(maxPoints),
  );

  return requestHistory<HistorySeries>(
    `/${source}`,
    params,
    signal,
  );
}


// ==========================================
// PERFORMANCE SUMMARY
// ==========================================

export function getHistorySummary(
  range: HistoryRange,
  signal?: AbortSignal,
) {

  return requestHistory<HistorySummary>(
    "/summary",
    rangeParams(range),
    signal,
  );
}


// ==========================================
// ALERT HISTORY
// ==========================================

export function getHistoryAlerts(
  range: HistoryRange,
  options: {
    severity?: AlertSeverity | "";
    kind?: AlertKind | "";
    limit?: number;
    offset?: number;
  } = {},
  signal?: AbortSignal,
) {

  const params = rangeParams(range);

  params.set(
    "limit",
    String(options.limit ?? 15),
  );

  params.set(
    "offset",
    String(options.offset ?? 0),
  );

  if (options.severity) {
    params.set(
      "severity",
      options.severity,
    );
  }

  if (options.kind) {
    params.set(
      "kind",
      options.kind,
    );
  }

  return requestHistory<HistoricalAlerts>(
    "/alerts",
    params,
    signal,
  );
}

export async function maintainHistory(action: "cleanup" | "clear"): Promise<{
  deleted_records: number;
  discarded_queued_records?: number;
}> {
  const response = await fetch(`${BASE_URL}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-NETRADAR-Settings": "1" },
    credentials: "omit",
    body: JSON.stringify({ confirmed: true }),
  });
  if (!response.ok) throw new Error(`History maintenance failed (${response.status}).`);
  return response.json();
}
