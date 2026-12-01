import { memo } from "react";

import {
  Wifi,
  Activity,
  ArrowDown,
  ArrowUp,
  Network,
  ShieldCheck,
  Monitor,
  Clock,
} from "lucide-react";

import { getNetworkConfiguration } from "../services/api";
import type { WifiInfo } from "../services/api";

import { usePolling } from "../hooks/usePolling";
import type { PollingResult } from "../hooks/usePolling";


// ==========================================
// TYPES
// ==========================================

interface WifiPanelProps {
  wifiResult: PollingResult<WifiInfo>;
}

interface DetailItem {
  label: string;
  value: unknown;
}


// ==========================================
// DATA FORMATTING
// ==========================================

function formatValue(value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "--";
  }

  if (Array.isArray(value)) {
    return value.length
      ? value.map(String).join(", ")
      : "--";
  }

  if (
    typeof value === "number" &&
    !Number.isFinite(value)
  ) {
    return "--";
  }

  return String(value);
}

function formatNumber(
  value: unknown,
  unit: string
): string {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "--";
  }

  return `${value} ${unit}`;
}

function formatTime(value: unknown): string {
  if (typeof value !== "string") {
    return "--";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "--"
    : date.toLocaleTimeString("id-ID");
}

function readField(
  data: object | null | undefined,
  ...keys: string[]
): unknown {
  if (!data) return null;

  const fields = data as Record<string, unknown>;

  for (const key of keys) {
    const value = fields[key];

    if (
      value !== null &&
      value !== undefined &&
      value !== ""
    ) {
      return value;
    }
  }

  return null;
}


// ==========================================
// REUSABLE DETAIL GRID
// ==========================================

function DetailGrid({
  items,
}: {
  items: DetailItem[];
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

      {items.map((item) => (
        <div
          key={item.label}
          className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4"
        >
          <p className="text-xs text-slate-500">
            {item.label}
          </p>

          <p className="mt-2 break-words text-sm font-medium text-slate-200">
            {formatValue(item.value)}
          </p>
        </div>
      ))}

    </div>
  );
}


// ==========================================
// SIGNAL GAUGE
// ==========================================

function SignalGauge({
  signal,
}: {
  signal: number | null;
}) {
  const validSignal =
    signal !== null &&
    Number.isFinite(signal)
      ? Math.min(100, Math.max(0, signal))
      : null;

  const color =
    validSignal === null
      ? "#64748b"
      : validSignal >= 75
      ? "#22c55e"
      : validSignal >= 40
      ? "#fbbf24"
      : "#ef4444";

  const quality =
    validSignal === null
      ? "Unavailable"
      : validSignal >= 75
      ? "Excellent"
      : validSignal >= 40
      ? "Moderate"
      : "Weak";

  return (
    <div className="mx-auto w-full max-w-[280px]">

      <svg
        viewBox="0 0 220 145"
        className="w-full"
        role="img"
        aria-label={
          validSignal === null
            ? "Wi-Fi signal unavailable"
            : `Wi-Fi signal ${validSignal} percent`
        }
      >

        <path
          d="M20 115 A90 90 0 0 1 200 115"
          fill="none"
          stroke="#263449"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {validSignal !== null &&
          validSignal > 0 && (
            <path
              d="M20 115 A90 90 0 0 1 200 115"
              fill="none"
              stroke={color}
              strokeWidth="12"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${validSignal} 100`}
              className="transition-all duration-500"
            />
          )}

        <text
          x="110"
          y="87"
          textAnchor="middle"
          fill={color}
          fontSize="36"
          fontWeight="700"
        >
          {validSignal === null
            ? "--"
            : `${validSignal}%`}
        </text>

        <text
          x="110"
          y="108"
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="12"
        >
          {quality}
        </text>

        <text
          x="20"
          y="140"
          textAnchor="middle"
          fill="#64748b"
          fontSize="10"
        >
          0%
        </text>

        <text
          x="200"
          y="140"
          textAnchor="middle"
          fill="#64748b"
          fontSize="10"
        >
          100%
        </text>

      </svg>

    </div>
  );
}


// ==========================================
// MAIN WIFI PANEL
// ==========================================

function WifiPanel({
  wifiResult,
}: WifiPanelProps) {

  // Wi-Fi data berasal dari shared state App.tsx.
  // Tidak melakukan polling Wi-Fi tambahan.

  const configResult = usePolling(
    getNetworkConfiguration,
    20000
  );

  const wifi = wifiResult.data;
  const config = configResult.data;

  const connected =
    !wifiResult.error &&
    wifi?.status !== "unavailable" &&
    wifi?.connected === true;

  const configInterface = readField(
    config,
    "interface",
    "interface_alias"
  );

  const configReady =
    connected &&
    !configResult.error &&
    config?.status === "success" &&
    (
      !configInterface ||
      configInterface === wifi?.interface
    );

  const currentWifi = connected
    ? wifi
    : null;

  const currentConfig = configReady
    ? config
    : null;

  const signal =
    connected &&
    typeof wifi?.signal_strength === "number"
      ? wifi.signal_strength
      : null;


  // ==========================================
  // CONNECTION STATUS
  // ==========================================

  const status =
    wifiResult.loading
      ? "Connecting"
      : wifiResult.error ||
        wifi?.status === "unavailable"
      ? "Unavailable"
      : connected
      ? "Connected"
      : wifi?.connected === false
      ? "Disconnected"
      : "Unknown";

  const statusColor =
    status === "Connected"
      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
      : status === "Connecting"
      ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
      : "border-red-500/20 bg-red-500/10 text-red-400";


  // ==========================================
  // WIRELESS CONNECTION DETAILS
  // ==========================================

  const wirelessDetails = [
    {
      label: "Frequency Band",
      value: currentWifi?.band,
    },
    {
      label: "Channel",
      value: currentWifi?.channel,
    },
    {
      label: "Radio Type",
      value: currentWifi?.radio_type,
    },
    {
      label: "Authentication",
      value: currentWifi?.authentication,
    },
    {
      label: "Encryption",
      value: currentWifi?.encryption,
    },
    {
      label: "Network Type",
      value: currentWifi?.network_type,
    },
    {
      label: "Connection Mode",
      value: currentWifi?.connection_mode,
    },
  ];


  // ==========================================
  // ADAPTER INFORMATION
  // ==========================================

  const adapterDetails = [
    {
      label: "SSID",
      value: currentWifi?.ssid,
    },
    {
      label: "BSSID",
      value: currentWifi?.bssid,
    },
    {
      label: "Network Interface",
      value: currentWifi?.interface,
    },
    {
      label: "Wireless Adapter",
      value: currentWifi?.adapter,
    },
    {
      label: "MAC Address",
      value: currentWifi?.mac_address,
    },
    {
      label: "Interface Index",
      value: readField(
        currentConfig,
        "interface_index"
      ),
    },
  ];


  // ==========================================
  // NETWORK CONFIGURATION
  // ==========================================

  const networkDetails = [
    {
      label: "IPv4 Address",
      value: readField(
        currentConfig,
        "ipv4_address",
        "ipv4",
        "ip_address"
      ),
    },
    {
      label: "Default Gateway",
      value: readField(
        currentConfig,
        "gateway",
        "default_gateway"
      ),
    },
    {
      label: "Subnet Mask",
      value: readField(
        currentConfig,
        "subnet_mask"
      ),
    },
    {
      label: "Prefix Length",
      value: readField(
        currentConfig,
        "prefix_length"
      ),
    },
    {
      label: "Network Address",
      value: readField(
        currentConfig,
        "network_address"
      ),
    },
    {
      label: "Broadcast Address",
      value: readField(
        currentConfig,
        "broadcast_address"
      ),
    },
    {
      label: "DNS Servers",
      value: readField(
        currentConfig,
        "dns_servers",
        "dns"
      ),
    },
    {
      label: "CIDR",
      value: readField(
        currentConfig,
        "cidr"
      ),
    },
    {
      label: "IP Assignment",
      value: readField(
        currentConfig,
        "ip_assignment",
        "assignment",
        "address_assignment",
        "ip_assignment_type"
      ),
    },
    {
      label: "Total IP Addresses",
      value: readField(
        currentConfig,
        "total_addresses",
        "total_ip_addresses"
      ),
    },
  ];


  return (
    <section className="min-w-0 space-y-5">

      {/* WIFI HEADER */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex min-w-0 items-center gap-3">

            <div className="shrink-0 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">
              <Wifi className="h-6 w-6 text-cyan-400" />
            </div>

            <div className="min-w-0">

              <h2 className="text-xl font-semibold text-white">
                Wi-Fi Intelligence
              </h2>

              <p className="mt-1 break-words text-sm text-slate-400">
                {connected
                  ? formatValue(wifi?.ssid)
                  : "Wireless connection monitoring"}
              </p>

            </div>

          </div>

          <div
            role="status"
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium ${statusColor}`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            {status}
          </div>

        </div>

      </div>


      {/* CONNECTION WARNING */}

      {!connected && !wifiResult.loading && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-400">
          Wi-Fi information is currently unavailable.
          NETRADAR will continue checking automatically.
        </div>
      )}


      {/* SIGNAL AND WIRELESS DETAILS */}

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">

        {/* SIGNAL QUALITY */}

        <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-emerald-500/10 p-2.5">
              <Activity className="h-5 w-5 text-emerald-400" />
            </div>

            <div>
              <h3 className="font-semibold text-white">
                Signal Quality
              </h3>

              <p className="text-xs text-slate-500">
                Wireless signal strength
              </p>
            </div>

          </div>

          <div className="my-6">
            <SignalGauge signal={signal} />
          </div>

          <div className="grid grid-cols-2 gap-3">

            <div className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4">

              <p className="text-xs text-slate-500">
                RSSI
              </p>

              <p className="mt-2 text-xl font-semibold text-cyan-400">
                {formatNumber(
                  currentWifi?.rssi_dbm,
                  "dBm"
                )}
              </p>

            </div>

            <div className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4">

              <p className="text-xs text-slate-500">
                Frequency Band
              </p>

              <p className="mt-2 text-xl font-semibold text-white">
                {formatValue(currentWifi?.band)}
              </p>

            </div>

          </div>

          <p className="mt-4 text-xs text-slate-500">
            Signal quality is estimated from the wireless
            adapter signal percentage.
          </p>

        </div>


        {/* WIRELESS CONNECTION */}

        <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

          <div className="mb-5 flex items-center gap-3">

            <div className="rounded-xl bg-cyan-500/10 p-2.5">
              <ShieldCheck className="h-5 w-5 text-cyan-400" />
            </div>

            <div>
              <h3 className="font-semibold text-white">
                Wireless Connection
              </h3>

              <p className="text-xs text-slate-500">
                Radio and security parameters
              </p>
            </div>

          </div>

          <div className="divide-y divide-slate-800">

            {wirelessDetails.map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-4 py-3"
              >
                <span className="text-sm text-slate-400">
                  {item.label}
                </span>

                <span className="max-w-[60%] break-words text-right text-sm font-medium text-slate-200">
                  {formatValue(item.value)}
                </span>
              </div>
            ))}

          </div>

        </div>

      </div>


      {/* WIFI LINK RATES */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

        {[
          {
            label: "Receive Link Rate",
            value: currentWifi?.receive_rate_mbps,
            icon: ArrowDown,
            color: "text-cyan-400",
            background: "bg-cyan-500/10",
          },
          {
            label: "Transmit Link Rate",
            value: currentWifi?.transmit_rate_mbps,
            icon: ArrowUp,
            color: "text-violet-400",
            background: "bg-violet-500/10",
          },
        ].map((item) => {

          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5"
            >

              <div className="flex items-center gap-3">

                <div className={`rounded-xl p-3 ${item.background}`}>
                  <Icon className={`h-5 w-5 ${item.color}`} />
                </div>

                <p className="text-sm text-slate-400">
                  {item.label}
                </p>

              </div>

              <p className={`mt-5 text-3xl font-bold tracking-tight ${item.color}`}>
                {formatNumber(item.value, "Mbps")}
              </p>

              <p className="mt-3 text-xs text-slate-500">
                Negotiated Wi-Fi rate, not actual internet
                throughput.
              </p>

            </div>
          );
        })}

      </div>


      {/* WIRELESS ADAPTER DETAILS */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-violet-500/10 p-2.5">
            <Monitor className="h-5 w-5 text-violet-400" />
          </div>

          <div>
            <h3 className="font-semibold text-white">
              Wireless Adapter Details
            </h3>

            <p className="text-xs text-slate-500">
              Network identity and hardware information
            </p>
          </div>

        </div>

        <DetailGrid items={adapterDetails} />

      </div>


      {/* NETWORK CONFIGURATION */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-blue-500/10 p-2.5">
              <Network className="h-5 w-5 text-blue-400" />
            </div>

            <div>
              <h3 className="font-semibold text-white">
                Network Configuration
              </h3>

              <p className="text-xs text-slate-500">
                IP addressing and local network parameters
              </p>
            </div>

          </div>

          <span
            className={`rounded-full px-3 py-1.5 text-xs ${
              configReady
                ? "bg-emerald-500/10 text-emerald-400"
                : "bg-amber-500/10 text-amber-400"
            }`}
          >
            {configReady
              ? "Available"
              : configResult.loading
              ? "Loading"
              : "Unavailable"}
          </span>

        </div>

        <DetailGrid items={networkDetails} />

        <div className="mt-4 rounded-xl border border-cyan-500/10 bg-cyan-500/5 p-3 text-xs text-slate-400">
          Total IP addresses represents the subnet address
          space, not the number of connected devices.
        </div>

      </div>


      {/* UPDATE INFORMATION */}

      <div className="flex flex-wrap justify-between gap-3 rounded-xl border border-slate-800 bg-[#101827] p-4 text-xs text-slate-500">

        <div className="flex items-center gap-2">

          <Clock className="h-4 w-4 text-cyan-400" />

          Wi-Fi updated:{" "}
          {formatTime(wifi?.timestamp)}

        </div>

        <div className="flex items-center gap-2">

          <Clock className="h-4 w-4 text-blue-400" />

          Configuration updated:{" "}
          {formatTime(readField(config, "timestamp"))}

        </div>

        <span>
          Shared Wi-Fi polling enabled
        </span>

      </div>

    </section>
  );
}


// ==========================================
// OPTIMIZED EXPORT
// ==========================================

export default memo(WifiPanel);
