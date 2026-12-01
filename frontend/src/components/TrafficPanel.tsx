import VisibleChart from "./VisibleChart";
import { useState } from "react";

import {
  Activity,
  ArrowDown,
  ArrowUp,
  TrendingUp,
  Database,
  Globe,
  Network,
  Router,
  Wifi,
  Clock,
  AlertTriangle,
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

import type {
  useTelemetry,
  PingData,
} from "../hooks/useTelemetry";


// ==========================================
// TYPES
// ==========================================

interface TrafficPanelProps {
  stream: ReturnType<typeof useTelemetry>;
}

type ChartRange = 15 | 30 | 60;


// ==========================================
// FORMAT UTILITIES
// ==========================================

function formatNumber(
  value: number | null | undefined,
  decimals = 2
) {
  return typeof value === "number" &&
    Number.isFinite(value)
    ? value.toFixed(decimals)
    : "--";
}

function formatData(
  value: number | null | undefined
) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "--";
  }

  if (value >= 1000) {
    return `${(value / 1000).toFixed(3)} GB`;
  }

  return `${value.toFixed(2)} MB`;
}

function formatTime(
  value: string | undefined
) {
  if (!value) return "--";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "--"
    : date.toLocaleTimeString("id-ID");
}

function formatCount(
  value: number | null | undefined
) {
  return typeof value === "number" &&
    Number.isFinite(value)
    ? value.toLocaleString("id-ID")
    : "--";
}


// ==========================================
// STATISTICAL UTILITIES
// ==========================================

function calculateStatistics(
  values: Array<number | null>
) {
  const validValues = values.filter(
    (value): value is number =>
      typeof value === "number" &&
      Number.isFinite(value)
  );

  if (validValues.length === 0) {
    return {
      average: null,
      peak: null,
      minimum: null,
    };
  }

  return {
    average:
      validValues.reduce(
        (sum, value) => sum + value,
        0
      ) / validValues.length,

    peak: Math.max(...validValues),

    minimum: Math.min(...validValues),
  };
}


// ==========================================
// CONNECTION QUALITY COMPONENT
// ==========================================

function QualityCard({
  title,
  data,
  isGateway = false,
}: {
  title: string;
  data?: PingData;
  isGateway?: boolean;
}) {
  const Icon = isGateway ? Router : Globe;

  const reachable = data?.reachable;

  const status =
    reachable === true
      ? "Reachable"
      : reachable === false
      ? "No ICMP reply"
      : "Unavailable";

  const statusColor =
    reachable === true
      ? "bg-emerald-500/10 text-emerald-400"
      : reachable === false
      ? "bg-red-500/10 text-red-400"
      : "bg-amber-500/10 text-amber-400";

  const lossColor =
    data?.packet_loss_percent == null
      ? "text-slate-400"
      : data.packet_loss_percent === 0
      ? "text-emerald-400"
      : "text-red-400";

  const metrics = [
    {
      label: "Average Latency",
      value: formatNumber(data?.latency_ms),
      unit: "ms",
      color: "text-cyan-400",
    },
    {
      label: "Jitter",
      value: formatNumber(data?.jitter_ms),
      unit: "ms",
      color: "text-amber-400",
    },
    {
      label: "Packet Loss",
      value: formatNumber(
        data?.packet_loss_percent
      ),
      unit: "%",
      color: lossColor,
    },
  ];

  return (
    <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

        <div className="flex items-center gap-3">

          <div className="rounded-xl bg-cyan-500/10 p-3">
            <Icon className="h-5 w-5 text-cyan-400" />
          </div>

          <div>
            <h3 className="font-semibold text-white">
              {title}
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              {data?.target ?? "--"}
            </p>
          </div>

        </div>

        <span
          className={`rounded-full px-3 py-1.5 text-xs ${statusColor}`}
        >
          {status}
        </span>

      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

        {metrics.map((item) => (

          <div
            key={item.label}
            className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-3"
          >

            <p className="text-xs text-slate-500">
              {item.label}
            </p>

            <div className="mt-2 flex flex-wrap items-baseline gap-1">

              <span
                className={`text-xl font-bold ${item.color}`}
              >
                {item.value}
              </span>

              <span className="text-xs text-slate-500">
                {item.unit}
              </span>

            </div>

          </div>

        ))}

      </div>

      <div className="mt-5 divide-y divide-slate-800">

        {[
          {
            label: "Minimum RTT",
            value:
              data?.min_latency_ms != null
                ? `${formatNumber(data.min_latency_ms)} ms`
                : "--",
          },
          {
            label: "Maximum RTT",
            value:
              data?.max_latency_ms != null
                ? `${formatNumber(data.max_latency_ms)} ms`
                : "--",
          },
          {
            label: "Packets Sent",
            value: formatCount(data?.packets_sent),
          },
          {
            label: "Packets Received",
            value: formatCount(data?.packets_received),
          },
        ].map((item) => (

          <div
            key={item.label}
            className="flex items-center justify-between gap-3 py-3 text-sm"
          >

            <span className="text-slate-400">
              {item.label}
            </span>

            <span className="font-medium text-slate-200">
              {item.value}
            </span>

          </div>

        ))}

      </div>

      <div className="mt-3 border-t border-slate-800 pt-3 text-xs text-slate-500">

        Probe started: {formatTime(data?.timestamp)}

      </div>

    </div>
  );
}


// ==========================================
// MAIN TRAFFIC PANEL
// ==========================================

function TrafficPanel({
  stream,
}: TrafficPanelProps) {

  const {
    telemetry,
    history,
    connection,
  } = stream;

  const [chartRange, setChartRange] =
    useState<ChartRange>(60);

  const traffic = telemetry?.traffic;
  const latency = telemetry?.latency;

  const trafficReady =
    connection === "connected" &&
    traffic?.status === "success";

  const currentTraffic = trafficReady
    ? traffic
    : undefined;

  const latencyReady =
    trafficReady &&
    latency?.interface === traffic?.interface;

  const gateway = latencyReady
    ? latency?.gateway
    : undefined;

  const internet = latencyReady
    ? latency?.internet
    : undefined;


  // ==========================================
  // CHART DATA AND STATISTICS
  // ==========================================

  const chartData = history.slice(-chartRange);

  const downloadStats = calculateStatistics(
    chartData.map((point) => point.download)
  );

  const uploadStats = calculateStatistics(
    chartData.map((point) => point.upload)
  );


  // ==========================================
  // CONNECTION STATUS
  // ==========================================

  const connectionColor =
    connection === "connected"
      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
      : connection === "connecting"
      ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
      : "border-red-500/20 bg-red-500/10 text-red-400";


  // ==========================================
  // TRAFFIC METRICS
  // ==========================================

  const metrics = [
    {
      label: "Current Download",
      value: currentTraffic?.download_mbps,
      icon: ArrowDown,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
      description: "Current measured traffic",
    },
    {
      label: "Current Upload",
      value: currentTraffic?.upload_mbps,
      icon: ArrowUp,
      color: "text-violet-400",
      background: "bg-violet-500/10",
      description: "Current measured traffic",
    },
    {
      label: "Peak Download",
      value: downloadStats.peak,
      icon: TrendingUp,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
      description: `Highest in selected ${chartRange} samples`,
    },
    {
      label: "Peak Upload",
      value: uploadStats.peak,
      icon: TrendingUp,
      color: "text-violet-400",
      background: "bg-violet-500/10",
      description: `Highest in selected ${chartRange} samples`,
    },
  ];


  // ==========================================
  // DATA CONSUMPTION
  // ==========================================

  const consumption = [
    {
      label: "Total Data Received",
      value: currentTraffic?.total_received_mb,
      icon: ArrowDown,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
    },
    {
      label: "Total Data Sent",
      value: currentTraffic?.total_sent_mb,
      icon: ArrowUp,
      color: "text-violet-400",
      background: "bg-violet-500/10",
    },
    {
      label: "Total Data Usage",
      value: currentTraffic?.total_usage_mb,
      icon: Database,
      color: "text-emerald-400",
      background: "bg-emerald-500/10",
    },
  ];

  const received =
    currentTraffic?.total_received_mb;

  const sent =
    currentTraffic?.total_sent_mb;

  const total =
    typeof received === "number" &&
    typeof sent === "number"
      ? received + sent
      : null;

  const downloadPercentage =
    total !== null &&
    total > 0 &&
    received !== undefined
      ? (received / total) * 100
      : null;

  const uploadPercentage =
    downloadPercentage !== null
      ? 100 - downloadPercentage
      : null;


  // ==========================================
  // PACKET STATISTICS
  // ==========================================

  const packetStatistics = [
    {
      label: "Packets Received",
      value: currentTraffic?.packets_received,
      color: "text-cyan-400",
    },
    {
      label: "Packets Sent",
      value: currentTraffic?.packets_sent,
      color: "text-violet-400",
    },
    {
      label: "Incoming Errors",
      value: currentTraffic?.errors_in,
      color: "text-amber-400",
    },
    {
      label: "Outgoing Errors",
      value: currentTraffic?.errors_out,
      color: "text-amber-400",
    },
    {
      label: "Incoming Drops",
      value: currentTraffic?.dropped_in,
      color: "text-red-400",
    },
    {
      label: "Outgoing Drops",
      value: currentTraffic?.dropped_out,
      color: "text-red-400",
    },
  ];


  return (
    <section className="min-w-0 space-y-5">

      {/* ==========================================
          TRAFFIC HEADER
      ========================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

              <Activity className="h-6 w-6 text-cyan-400" />

            </div>

            <div>

              <h2 className="text-xl font-semibold text-white">

                Traffic Analytics

              </h2>

              <p className="mt-1 text-sm text-slate-400">

                Real-time bandwidth and connection intelligence

              </p>

            </div>

          </div>

          <div
            role="status"
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs ${connectionColor}`}
          >

            <span className="h-2 w-2 rounded-full bg-current" />

            {connection === "connected"
              ? "WebSocket Connected"
              : connection === "connecting"
              ? "Connecting..."
              : "Disconnected — Retrying"}

          </div>

        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-800 pt-4 text-xs text-slate-400">

          <div className="flex items-center gap-2">

            <Wifi className="h-4 w-4 text-cyan-400" />

            Interface: {traffic?.interface ?? "--"}

          </div>

          <div className="flex items-center gap-2">

            <Activity className="h-4 w-4 text-cyan-400" />

            Collector: {traffic?.status ?? "waiting"}

          </div>

          <div className="flex items-center gap-2">

            <Clock className="h-4 w-4 text-cyan-400" />

            Sampling:{" "}

            {formatNumber(
              currentTraffic?.sampling_interval,
              3
            )} s

          </div>

        </div>

      </div>


      {/* CONNECTION WARNING */}

      {!trafficReady && (

        <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-400">

          <AlertTriangle className="h-5 w-5 shrink-0" />

          <span>

            Live traffic data is currently unavailable.
            NETRADAR will continue monitoring and reconnect
            automatically when needed.

          </span>

        </div>

      )}


      {/* ==========================================
          CURRENT AND PEAK TRAFFIC
      ========================================== */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {metrics.map((item) => {
          const Icon = item.icon;

          return (

            <div
              key={item.label}
              className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5 transition-colors hover:border-cyan-500/30"
            >

              <div className={`mb-4 inline-flex rounded-xl p-3 ${item.background}`}>

                <Icon className={`h-5 w-5 ${item.color}`} />

              </div>

              <p className="text-sm text-slate-400">

                {item.label}

              </p>

              <div className="mt-2 flex flex-wrap items-baseline gap-2">

                <span className={`text-3xl font-bold tracking-tight ${item.color}`}>

                  {formatNumber(item.value, 3)}

                </span>

                <span className="text-xs text-slate-500">

                  Mbps

                </span>

              </div>

              <p className="mt-3 text-xs text-slate-500">

                {item.description}

              </p>

            </div>

          );
        })}

      </div>


      {/* ==========================================
          BANDWIDTH ANALYTICS CHART
      ========================================== */}

      <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">

          <div>

            <h3 className="font-semibold text-white">

              Bandwidth Analytics

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Download and upload throughput in Mbps

            </p>

          </div>


          {/* CHART RANGE SELECTOR */}

          <div
            className="flex gap-1 rounded-xl border border-slate-800 bg-[#080e19] p-1"
            role="group"
            aria-label="Chart sample range"
          >

            {([15, 30, 60] as const).map((range) => (

              <button
                key={range}
                type="button"
                aria-pressed={chartRange === range}
                onClick={() => setChartRange(range)}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  chartRange === range
                    ? "bg-cyan-500/15 text-cyan-400"
                    : "text-slate-500 hover:text-white"
                }`}
              >

                {range}

              </button>

            ))}

          </div>

        </div>


        {/* REAL-TIME CHART */}

        <VisibleChart className="h-72 w-full">

          {chartData.length === 0 ? (

            <div className="flex h-full items-center justify-center text-sm text-slate-500">

              Waiting for traffic samples...

            </div>

          ) : (

            <ResponsiveContainer
              width="100%"
              height="100%"
            >

              <LineChart
                data={chartData}
                margin={{
                  top: 10,
                  right: 15,
                  bottom: 5,
                  left: 0,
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
                  tick={{ fontSize: 11 }}
                  minTickGap={35}
                />

                <YAxis
                  stroke="#64748b"
                  tick={{ fontSize: 11 }}
                  domain={[0, "auto"]}
                  width={60}
                />

                <Tooltip
                  contentStyle={{
                    backgroundColor: "#080e19",
                    border: "1px solid #334155",
                    borderRadius: "12px",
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
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                  connectNulls={false}
                />

                <Line
                  type="linear"
                  dataKey="upload"
                  name="Upload (Mbps)"
                  stroke="#a78bfa"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                  connectNulls={false}
                />

              </LineChart>

            </ResponsiveContainer>

          )}

       </VisibleChart>

        <p className="mt-2 text-xs text-slate-500">

          Showing {chartData.length} of {chartRange} selected samples

        </p>


        {/* TRAFFIC STATISTICS SUMMARY */}

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800 pt-5 sm:grid-cols-2 xl:grid-cols-4">

          {[
            {
              label: "Average Download",
              value: downloadStats.average,
              color: "text-cyan-400",
            },
            {
              label: "Average Upload",
              value: uploadStats.average,
              color: "text-violet-400",
            },
            {
              label: "Minimum Download",
              value: downloadStats.minimum,
              color: "text-cyan-400",
            },
            {
              label: "Minimum Upload",
              value: uploadStats.minimum,
              color: "text-violet-400",
            },
          ].map((item) => (

            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-[#080e19] p-4"
            >

              <p className="text-xs text-slate-500">

                {item.label}

              </p>

              <p className={`mt-2 text-xl font-semibold ${item.color}`}>

                {formatNumber(item.value, 3)}

                <span className="ml-2 text-xs font-normal text-slate-500">

                  Mbps

                </span>

              </p>

            </div>

          ))}

        </div>

      </div>


      {/* ==========================================
          CONNECTION QUALITY
      ========================================== */}

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">

        <QualityCard
          title="Gateway Quality"
          data={gateway}
          isGateway
        />

        <QualityCard
          title="Internet Quality"
          data={internet}
        />

      </div>


      {/* ==========================================
          DATA CONSUMPTION
      ========================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-emerald-500/10 p-3">

            <Database className="h-5 w-5 text-emerald-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">

              Data Consumption

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Cumulative network interface counters

            </p>

          </div>

        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

          {consumption.map((item) => {
            const Icon = item.icon;

            return (

              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-[#080e19] p-4"
              >

                <div className="flex items-center gap-3">

                  <div className={`rounded-lg p-2 ${item.background}`}>

                    <Icon className={`h-4 w-4 ${item.color}`} />

                  </div>

                  <p className="text-xs text-slate-400">

                    {item.label}

                  </p>

                </div>

                <p className={`mt-4 text-2xl font-bold ${item.color}`}>

                  {formatData(item.value)}

                </p>

              </div>

            );
          })}

        </div>


        {/* DATA DISTRIBUTION */}

        <div className="mt-6">

          <div className="mb-3 flex justify-between text-xs text-slate-400">

            <span>Traffic Distribution</span>

            <span>Received vs Sent</span>

          </div>

          <div className="flex h-3 overflow-hidden rounded-full bg-slate-800">

            {downloadPercentage !== null &&
              uploadPercentage !== null && (

                <>

                  <div
                    className="bg-cyan-400 transition-all duration-500"
                    style={{
                      width: `${downloadPercentage}%`,
                    }}
                  />

                  <div
                    className="bg-violet-400 transition-all duration-500"
                    style={{
                      width: `${uploadPercentage}%`,
                    }}
                  />

                </>

            )}

          </div>

          <div className="mt-3 flex flex-wrap justify-between gap-3 text-xs">

            <div className="flex items-center gap-2 text-cyan-400">

              <span className="h-2 w-2 rounded-full bg-cyan-400" />

              Received:{" "}

              {downloadPercentage !== null
                ? `${downloadPercentage.toFixed(2)}%`
                : "--"}

            </div>

            <div className="flex items-center gap-2 text-violet-400">

              <span className="h-2 w-2 rounded-full bg-violet-400" />

              Sent:{" "}

              {uploadPercentage !== null
                ? `${uploadPercentage.toFixed(2)}%`
                : "--"}

            </div>

          </div>

        </div>

      </div>


      {/* ==========================================
          NETWORK PACKET STATISTICS
      ========================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-blue-500/10 p-3">

            <Network className="h-5 w-5 text-blue-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">

              Network Packet Statistics

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Interface-level packet counters

            </p>

          </div>

        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">

          {packetStatistics.map((item) => (

            <div
              key={item.label}
              className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4"
            >

              <p className="text-xs text-slate-500">

                {item.label}

              </p>

              <p className={`mt-3 break-words text-xl font-semibold ${item.color}`}>

                {formatCount(item.value)}

              </p>

            </div>

          ))}

        </div>

        <p className="mt-4 text-xs text-slate-500">

          Interface packet drops and errors are cumulative
          counters and are not equivalent to ICMP packet loss.

        </p>

      </div>


      {/* ==========================================
          TELEMETRY FOOTER
      ========================================== */}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#101827] p-4 text-xs text-slate-500">

        <div className="flex items-center gap-2">

          <Activity className="h-4 w-4 text-cyan-400" />

          History buffer: {history.length}/60 samples

        </div>

        <div className="flex items-center gap-2">

          <Clock className="h-4 w-4 text-cyan-400" />

          Last traffic update:{" "}

          {formatTime(traffic?.timestamp)}

        </div>

        <span>

          Real-Time WebSocket Telemetry

        </span>

      </div>

    </section>
  );
}

export default TrafficPanel;
