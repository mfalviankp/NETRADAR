import ChannelAnalysisPanel from "./ChannelAnalysisPanel";
import { memo, useMemo, useState } from "react";

import {
  Radar,
  Wifi,
  Router,
  Activity,
  Radio,
  Search,
  ShieldCheck,
  RefreshCw,
  Clock,
  AlertTriangle,
  Users,
} from "lucide-react";

import { usePolling } from "../hooks/usePolling";

import { getWifiAnalyzer } from "../services/analyzerApi";

import type {
  AccessPoint,
  WifiNetwork,
} from "../services/analyzerApi";


// ==========================================
// CONFIGURATION
// ==========================================

const REFRESH_INTERVAL = 20000;

const BAND_FILTERS = [
  "All",
  "2.4 GHz",
  "5 GHz",
  "6 GHz",
  "Unknown",
];


// ==========================================
// FORMATTING UTILITIES
// ==========================================

function format(
  value: unknown,
  unit = ""
): string {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "--";
  }

  if (
    typeof value === "number" &&
    !Number.isFinite(value)
  ) {
    return "--";
  }

  return `${String(value)}${unit}`;
}

function formatTime(value?: string): string {

  if (!value) return "--";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "--"
    : date.toLocaleTimeString("id-ID");
}

function getSignalColor(
  signal: number | null
): string {

  if (signal === null) return "#64748b";

  if (signal >= 75) return "#22c55e";

  if (signal >= 40) return "#fbbf24";

  return "#ef4444";
}

function getSignalWidth(
  signal: number | null
): number {

  if (
    signal === null ||
    !Number.isFinite(signal)
  ) {
    return 0;
  }

  return Math.min(100, Math.max(0, signal));
}


// ==========================================
// ACCESS POINT CARD
// ==========================================

function AccessPointCard({
  network,
  ap,
}: {
  network: WifiNetwork;
  ap: AccessPoint;
}) {

  const signalColor = getSignalColor(
    ap.signal_strength
  );

  const details = [
    {
      label: "Frequency Band",
      value: format(ap.band),
    },
    {
      label: "Channel",
      value: format(ap.channel),
    },
    {
      label: "Radio Type",
      value: format(ap.radio_type),
    },
    {
      label: "Encryption",
      value: format(network.encryption),
    },
    {
      label: "Connected Stations",
      value: format(ap.connected_stations),
    },
    {
      label: "Channel Utilization",
      value: format(
        ap.channel_utilization_percent,
        "%"
      ),
    },
  ];

  return (
    <article className="min-w-0 rounded-2xl border border-slate-800 bg-[#080e19] p-4 transition-colors hover:border-cyan-500/30 sm:p-5">

      {/* NETWORK IDENTITY */}

      <div className="flex flex-wrap items-start justify-between gap-4">

        <div className="flex min-w-0 items-center gap-3">

          <div
            className="shrink-0 rounded-xl p-3"
            style={{
              backgroundColor: `${signalColor}18`,
            }}
          >

            <Wifi
              className="h-6 w-6"
              style={{ color: signalColor }}
            />

          </div>

          <div className="min-w-0">

            <h4 className="break-all font-semibold text-white">

              {network.hidden
                ? "Hidden Network"
                : network.ssid}

            </h4>

            <p className="mt-1 break-all font-mono text-xs text-slate-500">
              {ap.bssid}
            </p>

          </div>

        </div>

        <div className="text-right">

          <p
            className="text-2xl font-bold"
            style={{ color: signalColor }}
          >
            {format(ap.signal_strength, "%")}
          </p>

          <p
            className="text-xs"
            style={{ color: signalColor }}
          >
            {ap.signal_quality}
          </p>

        </div>

      </div>


      {/* SIGNAL STRENGTH */}

      <div className="my-5">

        <div className="mb-2 flex justify-between text-xs text-slate-500">
          <span>Signal Strength</span>
          <span>
            {format(ap.signal_strength, "%")}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Access point signal strength"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={
            ap.signal_strength ?? undefined
          }
          className="h-2 overflow-hidden rounded-full bg-slate-800"
        >

          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${getSignalWidth(
                ap.signal_strength
              )}%`,
              backgroundColor: signalColor,
            }}
          />

        </div>

      </div>


      {/* ACCESS POINT DETAILS */}

      <div className="grid grid-cols-2 gap-3">

        {details.map((item) => (

          <div
            key={item.label}
            className="min-w-0 rounded-xl border border-slate-800 bg-[#101827] p-3"
          >

            <p className="text-xs text-slate-500">
              {item.label}
            </p>

            <p className="mt-2 break-words text-sm font-semibold text-slate-200">
              {item.value}
            </p>

          </div>

        ))}

      </div>


      {/* SECURITY AND INTERFACE */}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">

        <span className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-400">

          <ShieldCheck className="h-4 w-4 shrink-0" />

          {format(network.authentication)}

        </span>

        <span className="text-xs text-slate-500">
          Interface: {format(network.interface)}
        </span>

      </div>

    </article>
  );
}


// ==========================================
// MAIN WIFI ANALYZER PANEL
// ==========================================

function WifiAnalyzerPanel() {

  const [search, setSearch] = useState("");

  const [bandFilter, setBandFilter] =
    useState("All");


  // ========================================
  // DATA POLLING
  // ========================================

  const {
    data,
    loading,
    error,
  } = usePolling(
    getWifiAnalyzer,
    REFRESH_INTERVAL
  );

  const available =
    !error &&
    (
      data?.status === "success" ||
      data?.status === "partial"
    );

  const scan = available ? data : null;

  const summary = scan?.summary;


  // ========================================
  // ACCESS POINT FLATTENING
  // ========================================

  const accessPoints = useMemo(() => {

    return (scan?.networks ?? []).flatMap(
      (network, networkIndex) =>

        network.access_points.map(
          (ap, apIndex) => ({

            id: `${networkIndex}-${apIndex}-${ap.bssid}`,

            network,

            ap,
          })
        )
    );

  }, [scan]);


  // ========================================
  // SEARCH AND BAND FILTER
  // ========================================

  const filteredAccessPoints = useMemo(() => {

    const query = search.trim().toLowerCase();

    return accessPoints
      .filter(({ network, ap }) => {

        const networkName = network.hidden
          ? "Hidden Network"
          : network.ssid;

        const matchesSearch =
          networkName.toLowerCase().includes(query) ||
          ap.bssid.toLowerCase().includes(query);

        const matchesBand =
          bandFilter === "All" ||
          (
            bandFilter === "Unknown"
              ? ap.band === null
              : ap.band === bandFilter
          );

        return matchesSearch && matchesBand;

      })
      .sort(
        (a, b) =>
          (b.ap.signal_strength ?? -1) -
          (a.ap.signal_strength ?? -1)
      );

  }, [
    accessPoints,
    search,
    bandFilter,
  ]);


  // ========================================
  // SUMMARY METRICS
  // ========================================

  const metrics = [
    {
      label: "Detected Networks",
      value: format(summary?.total_networks),
      icon: Wifi,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
    },
    {
      label: "Access Points",
      value: format(summary?.total_access_points),
      icon: Router,
      color: "text-violet-400",
      background: "bg-violet-500/10",
    },
    {
      label: "Strongest Signal",
      value: format(
        summary?.strongest_signal,
        "%"
      ),
      icon: Activity,
      color: "text-emerald-400",
      background: "bg-emerald-500/10",
    },
    {
      label: "Average Signal",
      value: format(
        summary?.average_signal,
        "%"
      ),
      icon: Radio,
      color: "text-blue-400",
      background: "bg-blue-500/10",
    },
  ];


  // ========================================
  // FREQUENCY DISTRIBUTION
  // ========================================

  const bands = [
    {
      label: "2.4 GHz",
      value: summary?.band_2_4_ghz,
      color: "#fbbf24",
    },
    {
      label: "5 GHz",
      value: summary?.band_5_ghz,
      color: "#22d3ee",
    },
    {
      label: "6 GHz",
      value: summary?.band_6_ghz,
      color: "#a78bfa",
    },
    {
      label: "Unknown",
      value: summary?.unknown_band,
      color: "#64748b",
    },
  ];

  const totalAP =
    summary?.total_access_points ?? 0;


  // ========================================
  // STATUS
  // ========================================

  const status = loading
    ? "Scanning..."
    : error
    ? "API Unavailable"
    : data?.status === "success"
    ? "Operational"
    : data?.status === "partial"
    ? "Partial Results"
    : "Unavailable";

  const statusColor =
    status === "Operational"
      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
      : loading || status === "Partial Results"
      ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
      : "border-red-500/20 bg-red-500/10 text-red-400";


  return (
    <div className="min-w-0 space-y-5">

      {/* ======================================
          ANALYZER HEADER
      ====================================== */}

      <header className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex min-w-0 items-center gap-3">

            <div className="shrink-0 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

              <Radar className="h-6 w-6 text-cyan-400" />

            </div>

            <div className="min-w-0">

              <h2 className="text-xl font-semibold text-white">

                Wi-Fi Analyzer

              </h2>

              <p className="mt-1 text-sm text-slate-400">

                Wireless environment intelligence and
                access point monitoring

              </p>

            </div>

          </div>

          <span
            role="status"
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium ${statusColor}`}
          >

            <span className="h-2 w-2 rounded-full bg-current" />

            {status}

          </span>

        </div>

      </header>


      {/* ======================================
          ERROR AND PARTIAL RESULT
      ====================================== */}

      {!loading &&
        (
          !available ||
          data?.status === "partial"
        ) && (

        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-400"
        >

          <AlertTriangle className="h-5 w-5 shrink-0" />

          <p>

            {error
              ? "Unable to connect to the analyzer API. NETRADAR will retry automatically."
              : data?.message ??
                "Wi-Fi scan data is currently unavailable."}

          </p>

        </div>

      )}


      {/* ======================================
          SUMMARY CARDS
      ====================================== */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {metrics.map((item) => {

          const Icon = item.icon;

          return (

            <div
              key={item.label}
              className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5"
            >

              <div className={`mb-4 inline-flex rounded-xl p-3 ${item.background}`}>

                <Icon className={`h-5 w-5 ${item.color}`} />

              </div>

              <p className="text-sm text-slate-400">
                {item.label}
              </p>

              <p className={`mt-2 text-3xl font-bold ${item.color}`}>
                {item.value}
              </p>

            </div>

          );
        })}

      </div>


      {/* ======================================
          FREQUENCY BAND DISTRIBUTION
      ====================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-6 flex items-center gap-3">

          <div className="rounded-xl bg-violet-500/10 p-3">

            <Radio className="h-5 w-5 text-violet-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">

              Frequency Band Distribution

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Detected access point entries by frequency band

            </p>

          </div>

        </div>

        <div className="space-y-5">

          {bands.map((item) => {

            const percentage =
              totalAP > 0
                ? Math.min(
                    100,
                    ((item.value ?? 0) / totalAP) * 100
                  )
                : 0;

            return (

              <div key={item.label}>

                <div className="mb-2 flex items-center justify-between gap-3 text-sm">

                  <span className="text-slate-300">
                    {item.label}
                  </span>

                  <span
                    className="font-medium"
                    style={{ color: item.color }}
                  >

                    {format(item.value)} AP

                    {available && (
                      <span className="ml-2 text-xs text-slate-500">
                        {percentage.toFixed(1)}%
                      </span>
                    )}

                  </span>

                </div>

                <div className="h-2 overflow-hidden rounded-full bg-slate-800">

                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${percentage}%`,
                      backgroundColor: item.color,
                    }}
                  />

                </div>

              </div>

            );
          })}

        </div>

      </div>


      {/* ======================================
          NEARBY WIRELESS NETWORKS
      ====================================== */}

      <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

          <div>

            <h3 className="font-semibold text-white">

              Nearby Wireless Networks

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Detected access points sorted by signal strength

            </p>

          </div>

          <span className="rounded-full bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-400">

            {available
              ? `${filteredAccessPoints.length} of ${accessPoints.length} AP`
              : "-- AP"}

          </span>

        </div>


        {/* SEARCH */}

        <div className="relative mb-4">

          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

          <input
            type="search"
            aria-label="Search SSID or BSSID"
            placeholder="Search SSID or BSSID..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            className="w-full rounded-xl border border-slate-800 bg-[#080e19] py-3 pl-10 pr-4 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-cyan-500/50"
          />

        </div>


        {/* FREQUENCY FILTER */}

        <div
          role="group"
          aria-label="Filter frequency band"
          className="mb-6 flex flex-wrap gap-2"
        >

          {BAND_FILTERS.map((band) => (

            <button
              type="button"
              key={band}
              aria-pressed={bandFilter === band}
              onClick={() => setBandFilter(band)}
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                bandFilter === band
                  ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
                  : "border-slate-800 bg-[#080e19] text-slate-400 hover:text-white"
              }`}
            >

              {band}

            </button>

          ))}

        </div>


        {/* ACCESS POINT CARDS */}

        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">

          {filteredAccessPoints.map(
            ({ id, network, ap }) => (

              <AccessPointCard
                key={id}
                network={network}
                ap={ap}
              />

            )
          )}

        </div>


        {/* EMPTY STATE */}

        {filteredAccessPoints.length === 0 && (

          <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-6 text-center">

            <Wifi className="mb-4 h-8 w-8 text-slate-600" />

            <p className="font-medium text-slate-300">

              {loading
                ? "Retrieving Wi-Fi networks..."
                : !available
                ? "Wi-Fi analyzer unavailable"
                : accessPoints.length === 0
                ? "No access points detected"
                : "No matching access points"}

            </p>

            <p className="mt-2 text-xs text-slate-500">

              {available && accessPoints.length > 0
                ? "Try changing the search or frequency filter."
                : "NETRADAR will check again automatically."}

            </p>

          </div>

        )}

      </div>

{/* ======================================
    CHANNEL & INTERFERENCE ANALYSIS
====================================== */}

<ChannelAnalysisPanel scan={scan} />
      {/* ======================================
          BSS LOAD INFORMATION
      ====================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-4 flex items-center gap-3">

          <div className="rounded-xl bg-blue-500/10 p-3">

            <Users className="h-5 w-5 text-blue-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">

              BSS Load Intelligence

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Access point reported network load

            </p>

          </div>

        </div>

        <p className="text-sm leading-relaxed text-slate-400">

          Connected Stations and Channel Utilization
          are optional values reported by access points.
          Not every access point provides BSS Load data.

        </p>

        <p className="mt-3 text-xs leading-relaxed text-slate-500">

          Station count does not identify individual
          devices. Channel utilization does not directly
          measure network interference. Scan results may
          contain observations cached by Windows.

        </p>

      </div>


      {/* ======================================
          SCAN AND CACHE METADATA
      ====================================== */}

      <footer className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#101827] p-4 text-xs text-slate-500">

        <div className="flex items-center gap-2">

          <RefreshCw className="h-4 w-4 text-cyan-400" />

          Auto refresh: 20s after request

        </div>

        <div className="flex items-center gap-2">

          <Clock className="h-4 w-4 text-blue-400" />

          Last collected:{" "}
          {formatTime(data?.timestamp)}

        </div>

        <span className="rounded-lg bg-slate-800 px-3 py-1.5">

          {data?.cache.cached === true
            ? "API cache hit"
            : data?.cache.cached === false
            ? "New collector result"
            : "Cache unavailable"}

        </span>

        <span>

          Cache TTL:{" "}
          {format(data?.cache.ttl_seconds, "s")}

        </span>

      </footer>

    </div>
  );
}

export default memo(WifiAnalyzerPanel);
