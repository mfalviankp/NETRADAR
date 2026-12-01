import {
  Activity,
  ArrowDown,
  ArrowUp,
  Database,
  Globe,
  Network,
  Router,
  Wifi,
} from "lucide-react";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

import { useTelemetry } from "../hooks/useTelemetry";


function formatNumber(
  value: number | null | undefined,
  decimals = 2
) {
  if (value === null || value === undefined) {
    return "--";
  }

  return value.toFixed(decimals);
}


function formatData(
  value: number | null | undefined
) {
  if (value === null || value === undefined) {
    return "--";
  }

  if (value >= 1000) {
    return `${(value / 1000).toFixed(3)} GB`;
  }

  return `${value.toFixed(2)} MB`;
}


function TrafficPanel() {
  const {
    telemetry,
    history,
    connection,
  } = useTelemetry();

  const traffic = telemetry?.traffic;
  const trafficReady =
    connection === "connected" &&
    traffic?.status === "success";

  const latency = telemetry?.latency;

  const gateway =
    trafficReady &&
    latency?.interface === traffic?.interface
      ? latency?.gateway
      : undefined;

  const internet =
    trafficReady &&
    latency?.interface === traffic?.interface
      ? latency?.internet
      : undefined;

  const connectionColor =
    connection === "connected"
      ? "text-emerald-400"
      : connection === "connecting"
      ? "text-yellow-400"
      : "text-red-400";

  const metrics = [
    {
      label: "Download",
      value: formatNumber(
        trafficReady
          ? traffic?.download_mbps
          : null,
        3
      ),
      unit: "Mbps",
      icon: ArrowDown,
      color: "text-cyan-400",
    },
    {
      label: "Upload",
      value: formatNumber(
        trafficReady
          ? traffic?.upload_mbps
          : null,
        3
      ),
      unit: "Mbps",
      icon: ArrowUp,
      color: "text-violet-400",
    },
    {
      label: "Gateway Latency",
      value: formatNumber(
        gateway?.latency_ms
      ),
      unit: "ms",
      icon: Router,
      color: "text-emerald-400",
    },
    {
      label: "Internet Latency",
      value: formatNumber(
        internet?.latency_ms
      ),
      unit: "ms",
      icon: Globe,
      color: "text-emerald-400",
    },
    {
      label: "Internet Jitter",
      value: formatNumber(
        internet?.jitter_ms
      ),
      unit: "ms",
      icon: Activity,
      color: "text-amber-400",
    },
    {
      label: "Internet Packet Loss",
      value: formatNumber(
        internet?.packet_loss_percent
      ),
      unit: "%",
      icon: Network,
      color:
        internet?.packet_loss_percent == null
          ? "text-slate-400"
          : internet.packet_loss_percent === 0
          ? "text-emerald-400"
          : "text-red-400",
    },
  ];

  return (
    <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div className="flex items-center gap-3">

          <div className="rounded-xl bg-cyan-500/10 p-3">
            <Activity className="h-6 w-6 text-cyan-400" />
          </div>

          <div>
            <h2 className="text-xl font-semibold text-white">
              Real-Time Traffic Monitoring
            </h2>

            <p className="text-sm text-slate-400">
              Live bandwidth and connection quality
            </p>
          </div>

        </div>

        <div className={`flex items-center gap-2 text-sm ${connectionColor}`}>

          <span className="h-2 w-2 animate-pulse rounded-full bg-current" />

          {connection === "connected"
            ? "WebSocket Connected"
            : connection === "connecting"
            ? "Connecting..."
            : "Disconnected — Retrying"}

        </div>

      </div>

      {/* CONNECTION STATUS */}

      {connection !== "connected" && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-400">
          Waiting for telemetry connection.
          NETRADAR will reconnect automatically.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">

        <Wifi className="h-4 w-4 text-cyan-400" />

        Interface: {traffic?.interface ?? "--"}

        <span className="text-slate-600">|</span>

        Collector: {traffic?.status ?? "waiting"}

      </div>

      {/* METRIC CARDS */}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >

              <Icon
                className={`mb-3 h-5 w-5 ${metric.color}`}
              />

              <p className="text-sm text-slate-400">
                {metric.label}
              </p>

              <div className="mt-2 flex items-baseline gap-2">

                <span className={`text-2xl font-bold ${metric.color}`}>
                  {metric.value}
                </span>

                <span className="text-xs text-slate-400">
                  {metric.unit}
                </span>

              </div>

            </div>
          );
        })}

      </div>

      {/* BANDWIDTH CHART */}

      <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/60 p-4">

        <div className="mb-5">

          <h3 className="font-semibold text-white">
            Live Bandwidth Usage
          </h3>

          <p className="mt-1 text-xs text-slate-400">
            Latest 60 samples · Mbps
          </p>

        </div>

        <div className="h-72 w-full">

          {history.length === 0 ? (

            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Waiting for traffic samples...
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
                  right: 15,
                  left: 0,
                  bottom: 5,
                }}
              >

                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1e293b"
                />

                <XAxis
                  dataKey="time"
                  stroke="#64748b"
                  tick={{ fontSize: 11 }}
                  minTickGap={35}
                />

                <YAxis
                  stroke="#64748b"
                  tick={{ fontSize: 11 }}
                  domain={[0, "auto"]}
                  width={55}
                />

                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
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

        </div>

      </div>

      {/* DATA CONSUMPTION */}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

        {[
          {
            label: "Total Data Received",
            value: traffic?.total_received_mb,
            icon: ArrowDown,
            color: "text-cyan-400",
          },
          {
            label: "Total Data Sent",
            value: traffic?.total_sent_mb,
            icon: ArrowUp,
            color: "text-violet-400",
          },
          {
            label: "Total Data Usage",
            value: traffic?.total_usage_mb,
            icon: Database,
            color: "text-emerald-400",
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >

              <Icon
                className={`mb-3 h-5 w-5 ${item.color}`}
              />

              <p className="text-sm text-slate-400">
                {item.label}
              </p>

              <p className={`mt-2 text-2xl font-bold ${item.color}`}>
                {formatData(item.value)}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Interface cumulative counter
              </p>

            </div>
          );
        })}

      </div>

      {/* FOOTER */}

      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-800 pt-4 text-xs text-slate-500">

        <span>
          Samples: {history.length}/60
        </span>

        <span>
          Last traffic update:{" "}
          {traffic?.timestamp
            ? new Date(
                traffic.timestamp
              ).toLocaleTimeString("id-ID")
            : "--"}
        </span>

        <span>
          Last internet probe started:{" "}
          {internet?.timestamp
            ? new Date(
                internet.timestamp
              ).toLocaleTimeString("id-ID")
            : "--"}
        </span>

      </div>

    </section>
  );
}

export default TrafficPanel;
