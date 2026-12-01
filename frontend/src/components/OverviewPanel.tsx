import VisibleChart from "./VisibleChart";
import {
  ArrowDown,
  ArrowUp,
  Activity,
  Network,
  Wifi,
  Cpu,
  ShieldCheck,
} from "lucide-react";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

import type {
  SystemInfo,
  WifiInfo,
} from "../services/api";

import type { useTelemetry } from "../hooks/useTelemetry";


// ==========================================
// TYPES
// ==========================================

interface OverviewPanelProps {
  stream: ReturnType<typeof useTelemetry>;
  system: SystemInfo | null;
  backendOnline: boolean;
  wifi: WifiInfo | null;
}


// ==========================================
// FORMAT UTILITIES
// ==========================================

function format(
  value: number | null | undefined,
  decimals = 2
) {
  return typeof value === "number" &&
    Number.isFinite(value)
    ? value.toFixed(decimals)
    : "--";
}


// ==========================================
// MAIN OVERVIEW PANEL
// ==========================================

function OverviewPanel({
  stream,
  system,
  backendOnline,
  wifi,
}: OverviewPanelProps) {

  const {
    telemetry,
    history,
    connection,
  } = stream;

  // Wi-Fi menggunakan shared state dari App.tsx.
  // Tidak ada polling atau koneksi WebSocket tambahan.


  // ==========================================
  // TELEMETRY DATA
  // ==========================================

  const traffic = telemetry?.traffic;
  const latency = telemetry?.latency;

  const trafficReady =
    connection === "connected" &&
    traffic?.status === "success";

  const latencyReady =
    trafficReady &&
    latency?.interface === traffic?.interface;

  const internet = latencyReady
    ? latency?.internet
    : undefined;

  const gateway = latencyReady
    ? latency?.gateway
    : undefined;


  // ==========================================
  // WIFI SUMMARY
  // ==========================================

  const wifiConnected =
    wifi?.status !== "unavailable" &&
    wifi?.connected === true;

  const signal =
    wifiConnected &&
    typeof wifi?.signal_strength === "number" &&
    Number.isFinite(wifi.signal_strength)
      ? Math.min(
          100,
          Math.max(0, wifi.signal_strength)
        )
      : null;

  const signalColor =
    signal === null
      ? "#64748b"
      : signal >= 75
      ? "#22c55e"
      : signal >= 40
      ? "#fbbf24"
      : "#ef4444";

  const signalQuality =
    signal === null
      ? "Unavailable"
      : signal >= 75
      ? "Excellent"
      : signal >= 40
      ? "Moderate"
      : "Weak";


  // ==========================================
  // NETWORK METRICS
  // ==========================================

  const metrics = [
    {
      label: "Download",
      value: format(
        trafficReady
          ? traffic?.download_mbps
          : null,
        3
      ),
      unit: "Mbps",
      icon: ArrowDown,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
    },
    {
      label: "Upload",
      value: format(
        trafficReady
          ? traffic?.upload_mbps
          : null,
        3
      ),
      unit: "Mbps",
      icon: ArrowUp,
      color: "text-violet-400",
      background: "bg-violet-500/10",
    },
    {
      label: "Internet Latency",
      value: format(internet?.latency_ms),
      unit: "ms",
      icon: Activity,
      color:
        internet?.latency_ms == null
          ? "text-slate-400"
          : "text-emerald-400",
      background: "bg-emerald-500/10",
    },
    {
      label: "Internet Packet Loss",
      value: format(
        internet?.packet_loss_percent
      ),
      unit: "%",
      icon: Network,
      color:
        internet?.packet_loss_percent == null
          ? "text-slate-400"
          : internet.packet_loss_percent > 0
          ? "text-red-400"
          : "text-emerald-400",
      background: "bg-emerald-500/10",
    },
  ];


  // ==========================================
  // SYSTEM RESOURCES
  // ==========================================

  const resources = [
    {
      label: "CPU Usage",
      value: backendOnline
        ? system?.cpu_usage
        : null,
      defaultColor: "bg-cyan-400",
    },
    {
      label: "Memory Usage",
      value: backendOnline
        ? system?.memory_usage
        : null,
      defaultColor: "bg-violet-400",
    },
  ];


  // ==========================================
  // NETWORK HEALTH
  // ==========================================

  const health = [
    {
      label: "Backend API",
      status: backendOnline
        ? "Online"
        : "Unavailable",
      good: backendOnline,
    },
    {
      label: "WebSocket",
      status:
        connection === "connected"
          ? "Connected"
          : connection === "connecting"
          ? "Connecting"
          : "Disconnected",
      good: connection === "connected",
    },
    {
      label: "Gateway",
      status:
        gateway?.reachable === true
          ? "Reachable"
          : gateway?.reachable === false
          ? "No ICMP reply"
          : "Unknown",
      good: gateway?.reachable === true,
    },
    {
      label: "Internet Target",
      status:
        internet?.reachable === true
          ? "Reachable"
          : internet?.reachable === false
          ? "No ICMP reply"
          : "Unknown",
      good: internet?.reachable === true,
    },
  ];


  return (
    <section className="min-w-0 space-y-5">

      {/* ==========================================
          SECTION HEADER
      ========================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="text-lg font-semibold text-white">
            Network Intelligence
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            Live traffic and connection overview
          </p>

        </div>

        <span
          role="status"
          className={`flex items-center gap-2 text-xs ${
            trafficReady
              ? "text-emerald-400"
              : "text-amber-400"
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-current" />

          {trafficReady
            ? "Live telemetry"
            : "Waiting for telemetry"}
        </span>

      </div>


      {/* ==========================================
          NETWORK METRIC CARDS
      ========================================== */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {metrics.map((metric) => {

          const Icon = metric.icon;

          return (
            <div
              key={metric.label}
              className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5 transition-colors hover:border-cyan-500/30"
            >

              <div className={`mb-4 inline-flex rounded-xl p-3 ${metric.background}`}>

                <Icon
                  className={`h-5 w-5 ${metric.color}`}
                />

              </div>

              <p className="text-sm text-slate-400">
                {metric.label}
              </p>

              <div className="mt-2 flex flex-wrap items-baseline gap-2">

                <span className={`text-3xl font-bold tracking-tight ${metric.color}`}>
                  {metric.value}
                </span>

                <span className="text-xs text-slate-500">
                  {metric.unit}
                </span>

              </div>

            </div>
          );
        })}

      </div>


      {/* ==========================================
          BANDWIDTH AND WIFI OVERVIEW
      ========================================== */}

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-3">

        {/* BANDWIDTH CHART */}

        <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5 xl:col-span-2">

          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">

            <div>

              <h3 className="font-semibold text-white">
                Bandwidth Overview
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Real-time download and upload
              </p>

            </div>

            <span className="rounded-lg border border-slate-800 bg-[#080e19] px-3 py-1 text-xs text-slate-400">
              {history.length}/60 samples
            </span>

          </div>

          <VisibleChart className="h-64 w-full">

            {history.length === 0 ? (

              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Waiting for traffic data...
              </div>

            ) : (

              <ResponsiveContainer
                width="100%"
                height="100%"
              >

                <LineChart
                  data={history}
                  margin={{
                    top: 10,
                    right: 10,
                    left: 0,
                    bottom: 0,
                  }}
                >

                  <CartesianGrid
                    stroke="#263449"
                    strokeDasharray="3 3"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="time"
                    stroke="#64748b"
                    tick={{ fontSize: 10 }}
                    minTickGap={35}
                  />

                  <YAxis
                    stroke="#64748b"
                    tick={{ fontSize: 10 }}
                    domain={[0, "auto"]}
                    width={55}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#080e19",
                      border: "1px solid #334155",
                      borderRadius: "10px",
                      color: "#e2e8f0",
                    }}
                    labelStyle={{
                      color: "#94a3b8",
                    }}
                  />

                  <Legend />

                  <Line
                    type="linear"
                    dataKey="download"
                    name="Download (Mbps)"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls={false}
                  />

                  <Line
                    type="linear"
                    dataKey="upload"
                    name="Upload (Mbps)"
                    stroke="#a78bfa"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls={false}
                  />

                </LineChart>

              </ResponsiveContainer>

            )}

          </VisibleChart>

        </div>


        {/* ==========================================
            WIFI SIGNAL SUMMARY
        ========================================== */}

        <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-cyan-500/10 p-2.5">
              <Wifi className="h-5 w-5 text-cyan-400" />
            </div>

            <div>

              <h3 className="font-semibold text-white">
                Wi-Fi Signal
              </h3>

              <p className="text-xs text-slate-500">
                Wireless connection
              </p>

            </div>

          </div>


          {/* CIRCULAR SIGNAL INDICATOR */}

          <div className="my-6 flex justify-center">

            <div
              role="img"
              aria-label={
                signal === null
                  ? "Wi-Fi signal unavailable"
                  : `Wi-Fi signal ${signal} percent`
              }
              className="flex h-36 w-36 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(
                  ${signalColor} ${signal ?? 0}%,
                  #263449 ${signal ?? 0}%
                )`,
              }}
            >

              <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-[#101827]">

                <span
                  className="text-3xl font-bold"
                  style={{
                    color: signalColor,
                  }}
                >
                  {signal === null
                    ? "--"
                    : `${signal}%`}
                </span>

                <span className="mt-1 text-xs text-slate-400">
                  {signalQuality}
                </span>

              </div>

            </div>

          </div>


          {/* WIFI DETAILS */}

          <div className="space-y-3 border-t border-slate-800 pt-4 text-xs">

            {[
              {
                label: "SSID",
                value: wifiConnected
                  ? wifi?.ssid
                  : "--",
              },
              {
                label: "Frequency",
                value: wifiConnected
                  ? wifi?.band
                  : "--",
              },
              {
                label: "RSSI",
                value:
                  wifiConnected &&
                  wifi?.rssi_dbm != null
                    ? `${wifi.rssi_dbm} dBm`
                    : "--",
              },
              {
                label: "Security",
                value: wifiConnected
                  ? wifi?.authentication
                  : "--",
              },
            ].map((item) => (

              <div
                key={item.label}
                className="flex items-start justify-between gap-3"
              >

                <span className="text-slate-500">
                  {item.label}
                </span>

                <span className="max-w-[65%] break-all text-right font-medium text-slate-200">
                  {item.value ?? "--"}
                </span>

              </div>

            ))}

          </div>

        </div>

      </div>


      {/* ==========================================
          SYSTEM AND NETWORK HEALTH
      ========================================== */}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">

        {/* SYSTEM RESOURCES */}

        <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

          <div className="mb-6 flex items-center gap-3">

            <div className="rounded-xl bg-violet-500/10 p-2.5">
              <Cpu className="h-5 w-5 text-violet-400" />
            </div>

            <div>

              <h3 className="font-semibold text-white">
                System Resources
              </h3>

              <p className="text-xs text-slate-500">
                Device resource utilization
              </p>

            </div>

          </div>

          <div className="space-y-6">

            {resources.map((resource) => {

              const value =
                typeof resource.value === "number" &&
                Number.isFinite(resource.value)
                  ? Math.min(
                      100,
                      Math.max(0, resource.value)
                    )
                  : null;

              const color =
                value === null
                  ? "bg-slate-600"
                  : value >= 85
                  ? "bg-red-400"
                  : value >= 70
                  ? "bg-amber-400"
                  : resource.defaultColor;

              return (

                <div key={resource.label}>

                  <div className="mb-2 flex justify-between text-sm">

                    <span className="text-slate-400">
                      {resource.label}
                    </span>

                    <span className="font-medium text-slate-200">
                      {value === null
                        ? "--"
                        : `${value}%`}
                    </span>

                  </div>

                  <div
                    role="progressbar"
                    aria-label={resource.label}
                    aria-valuenow={value ?? undefined}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 overflow-hidden rounded-full bg-slate-800"
                  >

                    <div
                      className={`h-full rounded-full transition-all duration-500 ${color}`}
                      style={{
                        width: `${value ?? 0}%`,
                      }}
                    />

                  </div>

                </div>
              );
            })}

          </div>

        </div>


        {/* NETWORK HEALTH */}

        <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

          <div className="mb-5 flex items-center gap-3">

            <div className="rounded-xl bg-emerald-500/10 p-2.5">

              <ShieldCheck className="h-5 w-5 text-emerald-400" />

            </div>

            <div>

              <h3 className="font-semibold text-white">
                Network Health
              </h3>

              <p className="text-xs text-slate-500">
                Connectivity and service status
              </p>

            </div>

          </div>

          <div className="space-y-4">

            {health.map((item) => (

              <div
                key={item.label}
                className="flex flex-wrap items-center justify-between gap-2"
              >

                <span className="text-sm text-slate-400">
                  {item.label}
                </span>

                <span
                  className={`flex items-center gap-2 text-xs ${
                    item.good
                      ? "text-emerald-400"
                      : "text-amber-400"
                  }`}
                >

                  <span className="h-1.5 w-1.5 rounded-full bg-current" />

                  {item.status}

                </span>

              </div>

            ))}

          </div>

        </div>

      </div>

    </section>
  );
}

export default OverviewPanel;
