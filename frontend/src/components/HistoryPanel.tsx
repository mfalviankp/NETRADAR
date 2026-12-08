import { useState } from "react";

import {
  History,
  Database,
  RefreshCw,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Activity,
  ArrowDown,
  ArrowUp,
  Wifi,
  Timer,
  ShieldAlert,
} from "lucide-react";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import {
  useHistory,
  useHistoryAlerts,
} from "../hooks/useHistory";

import type {
  HistoryRange,
  HistorySeries,
  HistoryMetric,
  HistoryStatus,
  AlertSeverity,
  AlertKind,
} from "../services/historyApi";

import HistoryReportPanel from "./HistoryReportPanel";


// ==========================================
// STYLING
// ==========================================

const PANEL =
  "rounded-2xl border border-slate-800 " +
  "bg-slate-900/70 p-5";

const INNER =
  "rounded-xl border border-slate-800 " +
  "bg-slate-950/60 p-4";

const BUTTON =
  "rounded-lg border border-slate-700 " +
  "px-3 py-2 text-sm transition-colors " +
  "hover:bg-slate-800 disabled:opacity-40 " +
  "disabled:cursor-not-allowed";

const INPUT =
  "rounded-lg border border-slate-700 " +
  "bg-slate-950 px-3 py-2 text-sm " +
  "text-slate-200 outline-none " +
  "focus:border-cyan-500";


// ==========================================
// DATE RANGE CONFIGURATION
// ==========================================

type Preset = "1h" | "24h" | "7d" | "30d";

type Period = Preset | "custom";

const PERIODS: {
  value: Period;
  label: string;
}[] = [
  { value: "1h", label: "1 Hour" },
  { value: "24h", label: "24 Hours" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "custom", label: "Custom" },
];

const PERIOD_HOURS: Record<Preset, number> = {
  "1h": 1,
  "24h": 24,
  "7d": 168,
  "30d": 720,
};

const MAX_RANGE_MS =
  30 * 24 * 60 * 60 * 1000;

const ALERT_PAGE_SIZE = 15;


// ==========================================
// FORMATTING HELPERS
// ==========================================

function createRange(
  period: Preset,
): HistoryRange {
  const end = new Date();

  const start = new Date(
    end.getTime()
      - PERIOD_HOURS[period] * 60 * 60 * 1000,
  );

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function localDateInput(value: string) {
  const date = new Date(value);

  const local = new Date(
    date.getTime()
      - date.getTimezoneOffset() * 60_000,
  );

  return local.toISOString().slice(0, 16);
}

function formatDate(value: string) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatNumber(
  value: number | null | undefined,
  digits = 2,
) {
  if (
    value === null
    || value === undefined
    || !Number.isFinite(value)
  ) {
    return "—";
  }

  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function count(value: number | undefined) {
  return value === undefined
    ? "—"
    : value.toLocaleString("en-US");
}

function duration(seconds: number) {
  if (seconds >= 3600) {
    return `${formatNumber(seconds / 3600, 1)} h`;
  }

  if (seconds >= 60) {
    return `${formatNumber(seconds / 60, 1)} min`;
  }

  return `${seconds} s`;
}


// ==========================================
// COMMON UI COMPONENTS
// ==========================================

function EmptyState({
  message,
}: {
  message: string;
}) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 p-5 text-center">

      <Database
        size={24}
        className="text-slate-500"
      />

      <p className="text-sm text-slate-400">
        {message}
      </p>

    </div>
  );
}

function ErrorState({
  message,
}: {
  message: string;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-300"
    >

      <AlertTriangle
        size={20}
        className="shrink-0"
      />

      <div>
        <p className="text-sm font-medium">
          History request failed
        </p>

        <p className="mt-1 text-xs">
          {message}
        </p>
      </div>

    </div>
  );
}

function MetricCard({
  label,
  value,
  unit,
  detail,
  color,
  icon: Icon,
}: {
  label: string;
  value: string;
  unit: string;
  detail: string;
  color: string;
  icon: typeof Activity;
}) {
  return (
    <div className={INNER}>

      <div className="mb-3 flex items-center justify-between gap-2">

        <p className="text-xs text-slate-400">
          {label}
        </p>

        <Icon
          size={17}
          className={color}
        />

      </div>

      <div className="flex items-baseline gap-2">

        <span
          className={`text-2xl font-semibold ${color}`}
        >
          {value}
        </span>

        <span className="text-xs text-slate-500">
          {unit}
        </span>

      </div>

      <p className="mt-2 text-xs text-slate-500">
        {detail}
      </p>

    </div>
  );
}


// ==========================================
// STORAGE HEALTH PANEL
// ==========================================

function StorageStatus({
  status,
}: {
  status: HistoryStatus;
}) {
  const ready = status.status === "ready";

  const storage = status.storage;

  const records = status.records;

  return (
    <div className={PANEL}>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

        <div className="flex items-center gap-2">

          <Database
            size={18}
            className="text-cyan-400"
          />

          <h3 className="font-semibold text-slate-100">
            Storage Health
          </h3>

        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs ${
            ready
              ? "bg-emerald-500/10 text-emerald-400"
              : "bg-amber-500/10 text-amber-400"
          }`}
        >
          {ready ? "Storage Ready" : "Storage Degraded"}
        </span>

      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

        {[
          {
            label: "Traffic Samples",
            value: count(records?.traffic_samples),
          },
          {
            label: "Latency Samples",
            value: count(records?.latency_samples),
          },
          {
            label: "Wi-Fi Samples",
            value: count(records?.wifi_samples),
          },
          {
            label: "Alert Events",
            value: count(records?.alert_events),
          },
        ].map((item) => (

          <div
            key={item.label}
            className={INNER}
          >

            <p className="text-xs text-slate-400">
              {item.label}
            </p>

            <p className="mt-2 text-xl font-semibold text-slate-100">
              {item.value}
            </p>

          </div>
        ))}

      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-400 lg:grid-cols-4">

        <span>
          Database: {status.database.engine ?? "SQLite"}
        </span>

        <span>
          Writer: {storage.status}
        </span>

        <span>
          Retention: {storage.retention_days} days
        </span>

        <span>
          Journal: {status.database.journal_mode ?? "—"}
        </span>

        <span>
          Pending: {storage.queue_size}
        </span>

        <span>
          Written: {count(storage.written_records)}
        </span>

        <span
          className={
            storage.dropped_records > 0
              ? "text-amber-400"
              : "text-emerald-400"
          }
        >
          Dropped: {count(storage.dropped_records)}
        </span>

        <span>
          DB file: {
            status.database.database_size_bytes !== undefined
              ? `${formatNumber(
                  status.database.database_size_bytes / 1024,
                  1,
                )} KiB`
              : "—"
          }
        </span>

      </div>

      {storage.last_error && (
        <p className="mt-3 text-xs text-amber-400">
          {storage.last_error}
        </p>
      )}

      <p className="mt-3 text-xs text-slate-500">
        Record counts cover all retained data.
        Writer counters cover the current backend process.
      </p>

    </div>
  );
}


// ==========================================
// CHART CONFIGURATION
// ==========================================

interface ChartSeriesConfig {
  key: HistoryMetric;
  label: string;
  color: string;
}

type ChartRow = {
  time: number;
} & Partial<Record<HistoryMetric, number | null>>;


// ==========================================
// SESSION-AWARE CHART DATA
// ==========================================

function buildChartRows(
  series: HistorySeries,
  metrics: ChartSeriesConfig[],
) {
  const rows: ChartRow[] = [];

  let previousSession: string | null = null;

  let previousTime: number | null = null;

  for (const point of series.points) {

    const time = Date.parse(point.timestamp);

    if (!Number.isFinite(time)) continue;

    // Break the line between network sessions.

    if (
      previousTime !== null
      && previousSession !== null
      && point.session_id !== null
      && previousSession !== point.session_id
      && time > previousTime
    ) {
      const gap: ChartRow = {
        time: (previousTime + time) / 2,
      };

      for (const metric of metrics) {
        gap[metric.key] = null;
      }

      rows.push(gap);
    }

    const row: ChartRow = { time };

    for (const metric of metrics) {

      const value = point[metric.key];

      // Missing and mixed-session buckets
      // are not plotted as valid measurements.

      row[metric.key] =

        point.sample_count === 0
        || point.session_count !== 1
        || typeof value !== "number"
        || !Number.isFinite(value)

          ? null

          : metric.key === "connected_sample_ratio"

            ? value * 100

            : value;
    }

    rows.push(row);

    previousSession =
      point.session_count === 1
        ? point.session_id
        : null;

    previousTime = time;
  }

  return rows;
}


// ==========================================
// HISTORICAL LINE CHART
// ==========================================

function HistoricalChart({
  title,
  description,
  series,
  metrics,
  unit,
  range,
  percent = false,
  negative = false,
}: {
  title: string;
  description: string;
  series: HistorySeries;
  metrics: ChartSeriesConfig[];
  unit: string;
  range: HistoryRange;
  percent?: boolean;
  negative?: boolean;
}) {
  const rows = buildChartRows(
    series,
    metrics,
  );

  const hasData = rows.some(
    (row) => metrics.some(
      (metric) => typeof row[metric.key] === "number",
    ),
  );

  const mixedBuckets = series.points.filter(
    (point) => point.session_count > 1,
  ).length;

  const start = Date.parse(range.start);

  const end = Date.parse(range.end);

  function formatTick(value: number) {

    const date = new Date(value);

    if (end - start > 24 * 60 * 60 * 1000) {
      return date.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
      });
    }

    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <div className={PANEL}>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">

        <div>

          <h3 className="font-semibold text-slate-100">
            {title}
          </h3>

          <p className="mt-1 text-xs text-slate-400">
            {description}
          </p>

        </div>

        <span className="text-xs text-slate-500">
          {count(series.sample_count)} samples
        </span>

      </div>

      {!hasData ? (

        <EmptyState message="No valid measurements in the selected period." />

      ) : (

        <div className="h-64 min-w-0">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >

            <LineChart
              data={rows}
              margin={{
                top: 10,
                right: 15,
                left: 0,
                bottom: 5,
              }}
            >

              <CartesianGrid
                stroke="#263244"
                strokeDasharray="3 4"
                vertical={false}
              />

              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={[start, end]}
                tickFormatter={formatTick}
                tick={{
                  fontSize: 10,
                  fill: "#94a3b8",
                }}
                axisLine={false}
                tickLine={false}
                minTickGap={25}
              />

              <YAxis
                domain={
                  percent
                    ? [0, 100]
                    : negative
                      ? ["auto", "auto"]
                      : [0, "auto"]
                }
                tickFormatter={(value) =>
                  `${value} ${unit}`
                }
                tick={{
                  fontSize: 10,
                  fill: "#94a3b8",
                }}
                axisLine={false}
                tickLine={false}
                width={70}
              />

              <Tooltip
                labelFormatter={(value) =>
                  formatDate(
                    new Date(Number(value)).toISOString(),
                  )
                }
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: 12,
                  fontSize: 12,
                }}
                labelStyle={{
                  color: "#cbd5e1",
                }}
                itemStyle={{
                  color: "#e2e8f0",
                }}
              />

              <Legend
                wrapperStyle={{
                  fontSize: 11,
                }}
              />

              {metrics.map((metric) => (

                <Line
                  key={metric.key}
                  dataKey={metric.key}
                  name={metric.label}
                  stroke={metric.color}
                  strokeWidth={2}
                  type="linear"
                  dot={{ r: 1.5 }}
                  activeDot={{ r: 4 }}
                  connectNulls={false}
                  isAnimationActive={false}
                  unit={` ${unit}`}
                />

              ))}

            </LineChart>

          </ResponsiveContainer>

        </div>

      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">

        <span>
          Bucket: {duration(series.bucket_seconds)}
        </span>

        <span>
          Sample average
        </span>

        <span>
          Missing data shown as gaps
        </span>

        {mixedBuckets > 0 && (

          <span className="text-amber-400">
            {mixedBuckets} mixed-session buckets omitted
          </span>

        )}

      </div>

    </div>
  );
}


// ==========================================
// PERFORMANCE STATISTICS TABLE
// ==========================================

function StatisticsTable({
  data,
}: {
  data: {
    name: string;
    unit: string;
    stats: {
      count: number;
      average: number | null;
      minimum: number | null;
      maximum: number | null;
      p95: number | null;
    };
  }[];
}) {
  return (
    <div className={PANEL}>

      <h3 className="mb-1 font-semibold text-slate-100">
        Performance Statistics
      </h3>

      <p className="mb-4 text-xs text-slate-400">
        Calculated from valid stored measurements.
      </p>

      <div className="overflow-x-auto">

        <table className="w-full min-w-[620px] text-left text-sm">

          <thead className="border-b border-slate-800 text-xs text-slate-400">

            <tr>

              {[
                "Metric",
                "Average",
                "Minimum",
                "Maximum",
                "P95",
                "Samples",
              ].map((column) => (

                <th
                  key={column}
                  className="p-3 font-medium"
                >
                  {column}
                </th>

              ))}

            </tr>

          </thead>

          <tbody>

            {data.map((item) => (

              <tr
                key={item.name}
                className="border-b border-slate-800/70 text-slate-300"
              >

                <td className="p-3 text-slate-100">

                  {item.name}

                  <span className="ml-1 text-xs text-slate-500">
                    ({item.unit})
                  </span>

                </td>

                <td className="p-3">
                  {formatNumber(item.stats.average)}
                </td>

                <td className="p-3">
                  {formatNumber(item.stats.minimum)}
                </td>

                <td className="p-3">
                  {formatNumber(item.stats.maximum)}
                </td>

                <td className="p-3 text-cyan-300">
                  {formatNumber(item.stats.p95)}
                </td>

                <td className="p-3">
                  {count(item.stats.count)}
                </td>

              </tr>

            ))}

          </tbody>

        </table>

      </div>

      <p className="mt-3 text-xs text-slate-500">
        P95 uses the nearest-rank method.
        Missing values are excluded.
      </p>

    </div>
  );
}


// ==========================================
// HISTORICAL ALERT TABLE
// ==========================================

function AlertHistory({
  range,
  revision,
}: {
  range: HistoryRange;
  revision: number;
}) {
  const [severity, setSeverity] =
    useState<AlertSeverity | "">("");

  const [kind, setKind] =
    useState<AlertKind | "">("");

  const [offset, setOffset] = useState(0);

  const [retry, setRetry] = useState(0);

  const {
    data,
    loading,
    error,
  } = useHistoryAlerts(
    range,
    severity,
    kind,
    offset,
    ALERT_PAGE_SIZE,
    revision + retry,
  );

  return (
    <div className={PANEL}>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

        <div>

          <h3 className="font-semibold text-slate-100">
            Historical Alert Events
          </h3>

          <p className="mt-1 text-xs text-slate-400">
            Persistent anomaly lifecycle history
          </p>

        </div>

        <div className="flex flex-wrap gap-2">

          <select
            aria-label="Alert severity"
            value={severity}
            className={INPUT}
            onChange={(event) => {

              setSeverity(
                event.target.value as AlertSeverity | "",
              );

              setOffset(0);
            }}
          >

            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>

          </select>

          <select
            aria-label="Alert event type"
            value={kind}
            className={INPUT}
            onChange={(event) => {

              setKind(
                event.target.value as AlertKind | "",
              );

              setOffset(0);
            }}
          >

            <option value="">All Events</option>
            <option value="opened">Opened</option>
            <option value="escalated">Escalated</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="recovered">Recovered</option>
            <option value="closed">Closed</option>

          </select>

        </div>

      </div>

      {loading ? (

        <p
          role="status"
          className="py-8 text-center text-sm text-slate-400"
        >
          Loading historical alerts...
        </p>

      ) : error ? (

        <div className="space-y-3">

          <ErrorState message={error} />

          <button
            type="button"
            className={BUTTON}
            onClick={() => setRetry((value) => value + 1)}
          >
            Retry
          </button>

        </div>

      ) : !data?.items.length ? (

        <EmptyState message="No alert events match the selected range and filters." />

      ) : (

        <div className="overflow-x-auto">

          <table className="w-full min-w-[720px] text-left text-sm">

            <thead className="border-b border-slate-800 text-xs text-slate-400">

              <tr>
                <th className="p-3 font-medium">Time</th>
                <th className="p-3 font-medium">Alert</th>
                <th className="p-3 font-medium">Event</th>
                <th className="p-3 font-medium">Severity</th>
                <th className="p-3 font-medium">Message</th>
              </tr>

            </thead>

            <tbody>

              {data.items.map((event) => (

                <tr
                  key={event.event_id}
                  className="border-b border-slate-800/70"
                >

                  <td className="whitespace-nowrap p-3 text-xs text-slate-400">
                    {formatDate(event.occurred_at)}
                  </td>

                  <td className="p-3">

                    <p className="font-medium text-slate-200">
                      {event.title}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {event.alert_id.slice(0, 8)}
                    </p>

                  </td>

                  <td className="p-3 capitalize text-slate-300">
                    {event.kind}
                  </td>

                  <td className="p-3">

                    <span className={`rounded-full px-2 py-1 text-xs capitalize ${
                      event.severity === "critical"
                        ? "bg-red-500/10 text-red-400"
                        : event.severity === "warning"
                          ? "bg-amber-500/10 text-amber-400"
                          : "bg-blue-500/10 text-blue-400"
                    }`}>

                      {event.severity}

                    </span>

                  </td>

                  <td className="max-w-xs p-3 text-xs text-slate-400">
                    {event.message}
                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">

        <span className="text-xs text-slate-500">

          Page {Math.floor(offset / ALERT_PAGE_SIZE) + 1}

          {data && ` · ${data.count} events`}

        </span>

        <div className="flex gap-2">

          <button
            type="button"
            aria-label="Previous alert page"
            className={BUTTON}
            disabled={loading || offset === 0}
            onClick={() => {

              setOffset((value) =>
                Math.max(0, value - ALERT_PAGE_SIZE),
              );
            }}
          >

            <ChevronLeft size={16} />

          </button>

          <button
            type="button"
            aria-label="Next alert page"
            className={BUTTON}
            disabled={
              loading
              || !data?.has_more
              || data.next_offset === null
            }
            onClick={() => {

              if (data?.next_offset != null) {
                setOffset(data.next_offset);
              }
            }}
          >

            <ChevronRight size={16} />

          </button>

        </div>

      </div>

      <p className="mt-3 text-xs text-slate-500">
        Historical events do not indicate whether an
        alert is currently active.
      </p>

    </div>
  );
}


// ==========================================
// MAIN HISTORY PANEL
// ==========================================

export default function HistoryPanel() {

  const [period, setPeriod] =
    useState<Period>("24h");

  const [range, setRange] =
    useState<HistoryRange>(
      () => createRange("24h"),
    );

  const [revision, setRevision] =
    useState(0);

  const [customStart, setCustomStart] =
    useState(
      () => localDateInput(range.start),
    );

  const [customEnd, setCustomEnd] =
    useState(
      () => localDateInput(range.end),
    );

  const [filterError, setFilterError] =
    useState<string | null>(null);

  const {
    data,
    loading,
    error,
  } = useHistory(range, revision);

  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone;


  // ========================================
  // PRESET DATE RANGE
  // ========================================

  function selectPeriod(value: Period) {

    setPeriod(value);

    setFilterError(null);

    if (value === "custom") {

      setCustomStart(
        localDateInput(range.start),
      );

      setCustomEnd(
        localDateInput(range.end),
      );

      return;
    }

    setRange(createRange(value));

    setRevision((value) => value + 1);
  }


  // ========================================
  // CUSTOM DATE RANGE VALIDATION
  // ========================================

  function applyCustomRange() {

    const start = new Date(customStart);

    const end = new Date(customEnd);

    const startMs = start.getTime();

    const endMs = end.getTime();

    if (
      !Number.isFinite(startMs)
      || !Number.isFinite(endMs)
    ) {
      setFilterError(
        "Please enter valid start and end dates.",
      );

      return;
    }

    if (startMs >= endMs) {
      setFilterError(
        "Start time must be earlier than end time.",
      );

      return;
    }

    if (endMs - startMs > MAX_RANGE_MS) {
      setFilterError(
        "The maximum historical range is 30 days.",
      );

      return;
    }

    if (endMs > Date.now()) {
      setFilterError(
        "End time cannot be in the future.",
      );

      return;
    }

    setFilterError(null);

    setRange({
      start: start.toISOString(),
      end: end.toISOString(),
    });

    setRevision((value) => value + 1);
  }


  // ========================================
  // REFRESH HISTORY
  // ========================================

  function refresh() {

    if (period === "custom") {

      // Refresh the applied range, not unsaved edits.

      setRevision((value) => value + 1);

      return;
    }

    setRange(createRange(period));

    setRevision((value) => value + 1);
  }

  const summary = data?.summary;


  // ========================================
  // RENDER DASHBOARD
  // ========================================

  return (
    <div className="space-y-5">

      {/* ===================================
          HEADER AND DATE RANGE
      ==================================== */}

      <div className={PANEL}>

        <div className="flex flex-wrap items-start justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

              <History
                size={24}
                className="text-cyan-400"
              />

            </div>

            <div>

              <h2 className="text-xl font-bold text-slate-100">
                History &amp; Reports
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                Historical network performance analytics.
              </p>

            </div>

          </div>

          <button
            type="button"
            className={`${BUTTON} flex items-center gap-2 text-slate-200`}
            onClick={refresh}
          >

            <RefreshCw
              size={15}
              className={loading ? "animate-spin" : ""}
            />

            Refresh

          </button>

        </div>

        <div className="mt-5 flex flex-wrap gap-2">

          {PERIODS.map((item) => (

            <button
              key={item.value}
              type="button"
              aria-pressed={period === item.value}
              onClick={() => selectPeriod(item.value)}
              className={`rounded-lg border px-4 py-2 text-sm transition-colors ${
                period === item.value
                  ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                  : "border-slate-800 text-slate-400 hover:bg-slate-800"
              }`}
            >

              {item.label}

            </button>

          ))}

        </div>

        {period === "custom" && (

          <div className="mt-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4 md:grid-cols-[1fr_1fr_auto]">

            <label className="flex flex-col gap-2 text-xs text-slate-400">

              Start Date

              <input
                type="datetime-local"
                value={customStart}
                max={customEnd || undefined}
                className={INPUT}
                onChange={(event) =>
                  setCustomStart(event.target.value)
                }
              />

            </label>

            <label className="flex flex-col gap-2 text-xs text-slate-400">

              End Date

              <input
                type="datetime-local"
                value={customEnd}
                min={customStart || undefined}
                max={localDateInput(
                  new Date().toISOString(),
                )}
                className={INPUT}
                onChange={(event) =>
                  setCustomEnd(event.target.value)
                }
              />

            </label>

            <button
              type="button"
              onClick={applyCustomRange}
              className="self-end rounded-lg bg-cyan-500/15 px-4 py-2 text-sm font-medium text-cyan-300 hover:bg-cyan-500/25"
            >

              Apply Range

            </button>

          </div>

        )}

        {filterError && (

          <p
            role="alert"
            className="mt-3 text-xs text-red-400"
          >
            {filterError}
          </p>

        )}

        <div className="mt-4 space-y-1 text-xs text-slate-400">

          <p>
            Applied range: {formatDate(range.start)}
            {" — "}
            {formatDate(range.end)}
          </p>

          <p className="text-slate-500">
            Timezone: {timezone}.
            End time is exclusive. Maximum range: 30 days.
          </p>

        </div>

      </div>


      {/* ===================================
          LOADING AND ERROR STATES
      ==================================== */}

      {loading && (

        <div
          role="status"
          className={`${PANEL} flex items-center justify-center gap-3 py-12 text-sm text-slate-400`}
        >

          <RefreshCw
            size={18}
            className="animate-spin text-cyan-400"
          />

          Loading historical network data...

        </div>

      )}

      {error && (

        <ErrorState message={error} />

      )}


      {/* ===================================
          HISTORICAL DATA
      ==================================== */}

      {data && summary && (

        <>

          {/* =================================
              PERFORMANCE OVERVIEW
          ================================== */}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">

            <MetricCard
              label="Average Download"
              value={formatNumber(
                summary.traffic.download_mbps.average,
              )}
              unit="Mbps"
              detail={`Peak: ${formatNumber(
                summary.traffic.download_mbps.maximum,
              )} Mbps`}
              icon={ArrowDown}
              color="text-cyan-400"
            />

            <MetricCard
              label="Average Upload"
              value={formatNumber(
                summary.traffic.upload_mbps.average,
              )}
              unit="Mbps"
              detail={`Peak: ${formatNumber(
                summary.traffic.upload_mbps.maximum,
              )} Mbps`}
              icon={ArrowUp}
              color="text-violet-400"
            />

            <MetricCard
              label="Average Internet Latency"
              value={formatNumber(
                summary.latency.internet_rtt_ms.average,
              )}
              unit="ms"
              detail={`${count(
                summary.latency.internet_rtt_ms.count,
              )} measurements`}
              icon={Activity}
              color="text-blue-400"
            />

            <MetricCard
              label="P95 Internet Latency"
              value={formatNumber(
                summary.latency.internet_rtt_ms.p95,
              )}
              unit="ms"
              detail="95th percentile"
              icon={Timer}
              color="text-amber-400"
            />

            <MetricCard
              label="Average Packet Loss"
              value={formatNumber(
                summary.latency.packet_loss_percent.average,
              )}
              unit="%"
              detail="Internet ICMP measurements"
              icon={ShieldAlert}
              color="text-emerald-400"
            />

            <MetricCard
              label="Average Wi-Fi RSSI"
              value={formatNumber(
                summary.wifi.rssi_dbm.average,
                1,
              )}
              unit="dBm"
              detail={`${count(
                summary.wifi.rssi_dbm.count,
              )} measurements`}
              icon={Wifi}
              color="text-emerald-400"
            />

          </div>


          {/* =================================
              HISTORICAL TRAFFIC
          ================================== */}

          <HistoricalChart
            title="Historical Traffic"
            description="Download and upload throughput"
            series={data.traffic}
            range={range}
            unit="Mbps"
            metrics={[
              {
                key: "download_mbps",
                label: "Download",
                color: "#22d3ee",
              },
              {
                key: "upload_mbps",
                label: "Upload",
                color: "#a78bfa",
              },
            ]}
          />


          {/* =================================
              HISTORICAL NETWORK CHARTS
          ================================== */}

          <div className="grid min-w-0 gap-5 xl:grid-cols-2">

            <HistoricalChart
              title="Historical Latency"
              description="Gateway and internet round-trip time"
              series={data.latency}
              range={range}
              unit="ms"
              metrics={[
                {
                  key: "gateway_rtt_ms",
                  label: "Gateway RTT",
                  color: "#22d3ee",
                },
                {
                  key: "internet_rtt_ms",
                  label: "Internet RTT",
                  color: "#60a5fa",
                },
              ]}
            />

            <HistoricalChart
              title="Historical Jitter"
              description="Variation in measured round-trip time"
              series={data.latency}
              range={range}
              unit="ms"
              metrics={[
                {
                  key: "gateway_jitter_ms",
                  label: "Gateway Jitter",
                  color: "#a78bfa",
                },
                {
                  key: "internet_jitter_ms",
                  label: "Internet Jitter",
                  color: "#fbbf24",
                },
              ]}
            />

            <HistoricalChart
              title="Historical Packet Loss"
              description="Gateway and internet ICMP loss"
              series={data.latency}
              range={range}
              unit="%"
              percent
              metrics={[
                {
                  key: "gateway_packet_loss_percent",
                  label: "Gateway Loss",
                  color: "#f59e0b",
                },
                {
                  key: "packet_loss_percent",
                  label: "Internet Loss",
                  color: "#f87171",
                },
              ]}
            />

            <HistoricalChart
              title="Historical Wi-Fi Signal"
              description="Received signal strength indicator"
              series={data.wifi}
              range={range}
              unit="dBm"
              negative
              metrics={[
                {
                  key: "rssi_dbm",
                  label: "RSSI",
                  color: "#34d399",
                },
              ]}
            />

            <HistoricalChart
              title="Wi-Fi Signal Quality"
              description="Reported signal strength percentage"
              series={data.wifi}
              range={range}
              unit="%"
              percent
              metrics={[
                {
                  key: "signal_percent",
                  label: "Signal Strength",
                  color: "#22d3ee",
                },
              ]}
            />

            <HistoricalChart
              title="Wi-Fi Connection Samples"
              description="Connected sample ratio, not time-based uptime"
              series={data.wifi}
              range={range}
              unit="%"
              percent
              metrics={[
                {
                  key: "connected_sample_ratio",
                  label: "Connected Samples",
                  color: "#34d399",
                },
              ]}
            />

          </div>


          {/* =================================
              WIFI CONNECTION SUMMARY
          ================================== */}

          <div className={PANEL}>

            <h3 className="mb-4 font-semibold text-slate-100">
              Wi-Fi Connection Summary
            </h3>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

              {[
                {
                  label: "Connected Samples",
                  value: count(
                    summary.wifi.connection_samples.connected,
                  ),
                  color: "text-emerald-400",
                },
                {
                  label: "Disconnected Samples",
                  value: count(
                    summary.wifi.connection_samples.disconnected,
                  ),
                  color: "text-red-400",
                },
                {
                  label: "Unknown Samples",
                  value: count(
                    summary.wifi.connection_samples.unknown,
                  ),
                  color: "text-slate-400",
                },
                {
                  label: "Connected Sample Ratio",
                  value:
                    summary.wifi.connected_sample_percent === null
                      ? "—"
                      : `${formatNumber(
                          summary.wifi.connected_sample_percent,
                        )}%`,
                  color: "text-cyan-400",
                },
              ].map((item) => (

                <div
                  className={INNER}
                  key={item.label}
                >

                  <p className="text-xs text-slate-400">
                    {item.label}
                  </p>

                  <p className={`mt-2 text-xl font-semibold ${item.color}`}>
                    {item.value}
                  </p>

                </div>

              ))}

            </div>

            <p className="mt-3 text-xs text-slate-500">
              Connection ratio measures known Wi-Fi
              observations, not actual network uptime.
            </p>

          </div>


          {/* =================================
              PERFORMANCE STATISTICS
          ================================== */}

          <StatisticsTable
            data={[
              {
                name: "Download",
                unit: "Mbps",
                stats: summary.traffic.download_mbps,
              },
              {
                name: "Upload",
                unit: "Mbps",
                stats: summary.traffic.upload_mbps,
              },
              {
                name: "Gateway RTT",
                unit: "ms",
                stats: summary.latency.gateway_rtt_ms,
              },
              {
                name: "Internet RTT",
                unit: "ms",
                stats: summary.latency.internet_rtt_ms,
              },
              {
                name: "Gateway Jitter",
                unit: "ms",
                stats: summary.latency.gateway_jitter_ms,
              },
              {
                name: "Internet Jitter",
                unit: "ms",
                stats: summary.latency.internet_jitter_ms,
              },
              {
                name: "Gateway Packet Loss",
                unit: "%",
                stats: summary.latency.gateway_packet_loss_percent,
              },
              {
                name: "Internet Packet Loss",
                unit: "%",
                stats: summary.latency.packet_loss_percent,
              },
              {
                name: "Wi-Fi RSSI",
                unit: "dBm",
                stats: summary.wifi.rssi_dbm,
              },
              {
                name: "Wi-Fi Signal",
                unit: "%",
                stats: summary.wifi.signal_percent,
              },
            ]}
          />


          {/* =================================
              HISTORICAL ALERT SUMMARY
          ================================== */}

          <div className={PANEL}>

            <h3 className="mb-4 font-semibold text-slate-100">
              Historical Alert Summary
            </h3>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">

              {[
                {
                  label: "Opened",
                  value: summary.alerts.opened,
                  color: "text-cyan-400",
                },
                {
                  label: "Critical Opened",
                  value: summary.alerts.opened_critical,
                  color: "text-red-400",
                },
                {
                  label: "Warning Opened",
                  value: summary.alerts.opened_warning,
                  color: "text-amber-400",
                },
                {
                  label: "Escalated",
                  value: summary.alerts.escalated,
                  color: "text-orange-400",
                },
                {
                  label: "Acknowledged",
                  value: summary.alerts.acknowledged,
                  color: "text-blue-400",
                },
                {
                  label: "Recovered",
                  value: summary.alerts.recovered,
                  color: "text-emerald-400",
                },
                {
                  label: "Closed",
                  value: summary.alerts.closed,
                  color: "text-slate-400",
                },
                {
                  label: "Total Events",
                  value: summary.alerts.total_events,
                  color: "text-slate-200",
                },
              ].map((item) => (

                <div
                  key={item.label}
                  className={INNER}
                >

                  <p className="text-xs text-slate-400">
                    {item.label}
                  </p>

                  <p className={`mt-2 text-2xl font-semibold ${item.color}`}>
                    {count(item.value)}
                  </p>

                </div>

              ))}

            </div>

            <p className="mt-3 text-xs text-slate-500">

              {count(summary.alerts.unique_alerts)}

              {" distinct alert IDs represented in this period."}

            </p>

          </div>


          {/* =================================
              PERSISTENT ALERT HISTORY
          ================================== */}

          <AlertHistory
            key={`${range.start}:${range.end}`}
            range={range}
            revision={revision}
          />


          {/* =================================
              NETWORK PERFORMANCE REPORTS
              STAGE 8.8 & 8.9
              CSV AND PDF EXPORT
          ================================== */}

          <HistoryReportPanel
            key={`${range.start}:${range.end}:${revision}`}
            range={range}
          />


          {/* =================================
              DATABASE HEALTH
          ================================== */}

          <StorageStatus status={data.status} />

        </>

      )}

    </div>
  );
}
