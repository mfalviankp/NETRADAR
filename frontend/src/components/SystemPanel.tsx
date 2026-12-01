import { useState, memo } from "react";

import {
  Cpu,
  MemoryStick,
  Monitor,
  Network,
  Server,
  Search,
  CheckCircle,
  AlertTriangle,
} from "lucide-react";

import type {
  SystemInfo,
  NetworkInterface,
} from "../services/api";


// ==========================================
// TYPES
// ==========================================

interface SystemPanelProps {
  system: SystemInfo | null;
  interfaces: NetworkInterface[];
  backendOnline: boolean;
  loading: boolean;
}

type InterfaceFilter =
  | "all"
  | "active"
  | "inactive"
  | "unknown";


// ==========================================
// RESOURCE GAUGE
// ==========================================

function ResourceGauge({
  label,
  value,
  type,
}: {
  label: string;
  value: number | null | undefined;
  type: "cpu" | "memory";
}) {

  const percentage =
    typeof value === "number" &&
    Number.isFinite(value)
      ? Math.min(100, Math.max(0, value))
      : null;

  const Icon =
    type === "cpu"
      ? Cpu
      : MemoryStick;

  const color =
    percentage === null
      ? "#64748b"
      : percentage >= 85
      ? "#ef4444"
      : percentage >= 70
      ? "#fbbf24"
      : type === "cpu"
      ? "#22d3ee"
      : "#a78bfa";

  const status =
    percentage === null
      ? "Unavailable"
      : percentage >= 85
      ? "High Utilization"
      : percentage >= 70
      ? "Elevated Utilization"
      : "Normal Utilization";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

      <div className="flex items-center gap-3">

        <div className="rounded-xl bg-cyan-500/10 p-3">

          <Icon
            className="h-5 w-5"
            style={{ color }}
          />

        </div>

        <div>

          <h3 className="font-semibold text-white">
            {label}
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            Real-time resource monitoring
          </p>

        </div>

      </div>


      {/* CIRCULAR GAUGE */}

      <div className="mx-auto my-6 max-w-[190px]">

        <svg
          viewBox="0 0 160 160"
          className="w-full"
          role="img"
          aria-label={
            percentage === null
              ? `${label} unavailable`
              : `${label}: ${percentage}%`
          }
        >

          <circle
            cx="80"
            cy="80"
            r="65"
            fill="none"
            stroke="#263449"
            strokeWidth="10"
          />

          {percentage !== null &&
            percentage > 0 && (
              <circle
                cx="80"
                cy="80"
                r="65"
                fill="none"
                stroke={color}
                strokeWidth="10"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${percentage} 100`}
                transform="rotate(-90 80 80)"
                className="transition-all duration-500"
              />
          )}

          <text
            x="80"
            y="82"
            textAnchor="middle"
            fontSize="30"
            fontWeight="700"
            fill={color}
          >
            {percentage === null
              ? "--"
              : `${percentage.toFixed(1)}%`}
          </text>

          <text
            x="80"
            y="101"
            textAnchor="middle"
            fontSize="10"
            fill="#94a3b8"
          >
            Utilization
          </text>

        </svg>

      </div>


      {/* UTILIZATION STATUS */}

      <div className="flex items-center justify-center gap-2 border-t border-slate-800 pt-4">

        <span
          className="h-2 w-2 rounded-full"
          style={{
            backgroundColor: color,
          }}
        />

        <span
          className="text-sm font-medium"
          style={{ color }}
        >
          {status}
        </span>

      </div>

    </div>
  );
}


// ==========================================
// INTERFACE STATUS
// ==========================================

function InterfaceStatus({
  isUp,
}: {
  isUp: boolean | null | undefined;
}) {

  const status =
    isUp === true
      ? "UP"
      : isUp === false
      ? "DOWN"
      : "UNKNOWN";

  const color =
    isUp === true
      ? "bg-emerald-500/10 text-emerald-400"
      : isUp === false
      ? "bg-slate-800 text-slate-400"
      : "bg-amber-500/10 text-amber-400";

  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs ${color}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />

      {status}

    </span>
  );
}


// ==========================================
// MAIN SYSTEM PANEL
// ==========================================

function SystemPanel({
  system,
  interfaces,
  backendOnline,
  loading,
}: SystemPanelProps) {

  const [search, setSearch] =
    useState("");

  const [filter, setFilter] =
    useState<InterfaceFilter>("all");


  // ==========================================
  // INTERFACE STATISTICS
  // ==========================================

  const activeInterfaces = interfaces.filter(
    (item) => item.is_up === true
  );

  const inactiveInterfaces = interfaces.filter(
    (item) => item.is_up === false
  );

  const unknownInterfaces = interfaces.filter(
    (item) => item.is_up == null
  );


  // ==========================================
  // SEARCH AND FILTER
  // ==========================================

  const query = search.trim().toLowerCase();

  const filteredInterfaces = interfaces.filter(
    (item) => {

      const matchesSearch =
        item.interface.toLowerCase().includes(query) ||
        (item.addresses ?? []).some(
          (address) =>
            String(address.address ?? "")
              .toLowerCase()
              .includes(query)
        );

      const matchesFilter =
        filter === "all" ||
        (
          filter === "active" &&
          item.is_up === true
        ) ||
        (
          filter === "inactive" &&
          item.is_up === false
        ) ||
        (
          filter === "unknown" &&
          item.is_up == null
        );

      return matchesSearch && matchesFilter;
    }
  );


  // ==========================================
  // SUMMARY CARDS
  // ==========================================

  const summary = [
    {
      label: "Total Interfaces",
      value: interfaces.length,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
      icon: Network,
    },
    {
      label: "Active Interfaces",
      value: activeInterfaces.length,
      color: "text-emerald-400",
      background: "bg-emerald-500/10",
      icon: CheckCircle,
    },
    {
      label: "Inactive Interfaces",
      value: inactiveInterfaces.length,
      color: "text-slate-400",
      background: "bg-slate-500/10",
      icon: Network,
    },
    {
      label: "Unknown Interfaces",
      value: unknownInterfaces.length,
      color: "text-amber-400",
      background: "bg-amber-500/10",
      icon: AlertTriangle,
    },
  ];

  const filters: {
    label: string;
    value: InterfaceFilter;
  }[] = [
    {
      label: "All",
      value: "all",
    },
    {
      label: "Active",
      value: "active",
    },
    {
      label: "Inactive",
      value: "inactive",
    },
    {
      label: "Unknown",
      value: "unknown",
    },
  ];


  return (
    <section className="min-w-0 space-y-5">

      {/* ==========================================
          SYSTEM HEADER
      ========================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

              <Monitor className="h-6 w-6 text-cyan-400" />

            </div>

            <div>

              <h2 className="text-xl font-semibold text-white">
                System & Interfaces
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                Device resources and network adapters
              </p>

            </div>

          </div>

          <span
            role="status"
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs ${
              loading
                ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
                : backendOnline
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                : "border-red-500/20 bg-red-500/10 text-red-400"
            }`}
          >

            <span className="h-2 w-2 rounded-full bg-current" />

            {loading
              ? "Connecting..."
              : backendOnline
              ? "Backend Online"
              : "Backend Offline"}

          </span>

        </div>

      </div>


      {/* ==========================================
          CONNECTION WARNING
      ========================================== */}

      {!backendOnline && !loading && (

        <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-400">

          <AlertTriangle className="h-5 w-5 shrink-0" />

          <p>
            Live system data is unavailable.
            Previously collected information may be outdated.
            NETRADAR will retry automatically.
          </p>

        </div>

      )}


      {/* ==========================================
          CPU AND MEMORY GAUGES
      ========================================== */}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

        <ResourceGauge
          label="CPU Utilization"
          value={
            backendOnline
              ? system?.cpu_usage
              : null
          }
          type="cpu"
        />

        <ResourceGauge
          label="Memory Utilization"
          value={
            backendOnline
              ? system?.memory_usage
              : null
          }
          type="memory"
        />

      </div>


      {/* ==========================================
          SYSTEM INFORMATION
      ========================================== */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-violet-500/10 p-3">

            <Server className="h-5 w-5 text-violet-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">
              System Information
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Hardware and operating system details
            </p>

          </div>

        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">

          {[
            {
              label: "Hostname",
              value: system?.hostname,
            },
            {
              label: "Operating System",
              value: system?.operating_system,
            },
            {
              label: "OS Version",
              value: system?.os_version,
            },
            {
              label: "Architecture",
              value: system?.architecture,
            },
          ].map((item) => (

            <div
              key={item.label}
              className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4"
            >

              <p className="text-xs text-slate-500">
                {item.label}
              </p>

              <p className="mt-2 break-words text-sm font-medium text-slate-200">
                {item.value ?? "--"}
              </p>

            </div>

          ))}

        </div>

      </div>


      {/* ==========================================
          INTERFACE SUMMARY
      ========================================== */}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">

        {summary.map((item) => {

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
                {backendOnline
                  ? item.value
                  : "--"}
              </p>

            </div>

          );
        })}

      </div>


      {/* ==========================================
          NETWORK INTERFACE TABLE
      ========================================== */}

      <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-blue-500/10 p-3">

              <Network className="h-5 w-5 text-blue-400" />

            </div>

            <div>

              <h3 className="font-semibold text-white">
                Network Interfaces
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Physical and virtual network adapters
              </p>

            </div>

          </div>

          <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-400">

            {filteredInterfaces.length} of {interfaces.length} interfaces

          </span>

        </div>


        {/* SEARCH AND FILTER CONTROLS */}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">

          <div className="relative w-full sm:max-w-xs">

            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

            <input
              type="search"
              aria-label="Search network interfaces"
              placeholder="Search name or IP address..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              className="w-full rounded-xl border border-slate-800 bg-[#080e19] py-3 pl-10 pr-4 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-cyan-500/50"
            />

          </div>

          <div
            role="group"
            aria-label="Filter interface status"
            className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#080e19] p-1"
          >

            {filters.map((item) => (

              <button
                type="button"
                key={item.value}
                aria-pressed={filter === item.value}
                onClick={() =>
                  setFilter(item.value)
                }
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  filter === item.value
                    ? "bg-cyan-500/15 text-cyan-400"
                    : "text-slate-400 hover:text-white"
                }`}
              >

                {item.label}

              </button>

            ))}

          </div>

        </div>


        {/* STALE DATA WARNING */}

        {!backendOnline &&
          interfaces.length > 0 && (

            <p className="mb-4 text-xs text-amber-400">
              Showing last known interface information.
              Live updates are currently unavailable.
            </p>

        )}


        {/* INTERFACE TABLE */}

        <div className="overflow-x-auto rounded-xl border border-slate-800">

          <table className="w-full min-w-[700px] text-left text-sm">

            <thead className="bg-[#080e19] text-xs uppercase tracking-wider text-slate-500">

              <tr>

                <th className="px-4 py-4 font-medium">
                  Interface
                </th>

                <th className="px-4 py-4 font-medium">
                  Status
                </th>

                <th className="px-4 py-4 font-medium">
                  IPv4 Address
                </th>

                <th className="px-4 py-4 font-medium">
                  Link Speed
                </th>

                <th className="px-4 py-4 font-medium">
                  MTU
                </th>

              </tr>

            </thead>

            <tbody className="divide-y divide-slate-800">

              {filteredInterfaces.map((item) => {

                const ipv4 = (item.addresses ?? [])
                  .filter(
                    (address) =>
                      address.family === "AF_INET"
                  )
                  .map(
                    (address) =>
                      address.address
                  )
                  .join(", ");

                return (

                  <tr
                    key={item.interface}
                    className="transition-colors hover:bg-slate-800/40"
                  >

                    {/* INTERFACE NAME */}

                    <td className="px-4 py-4">

                      <div className="flex items-center gap-3">

                        <div className="rounded-lg bg-cyan-500/10 p-2">

                          <Network className="h-4 w-4 text-cyan-400" />

                        </div>

                        <span className="font-medium text-slate-200">

                          {item.interface}

                        </span>

                      </div>

                    </td>


                    {/* STATUS */}

                    <td className="px-4 py-4">

                      <InterfaceStatus
                        isUp={item.is_up}
                      />

                    </td>


                    {/* IPV4 ADDRESS */}

                    <td className="px-4 py-4 font-mono text-xs text-slate-300">

                      {ipv4 || "--"}

                    </td>


                    {/* LINK SPEED */}

                    <td className="whitespace-nowrap px-4 py-4 text-slate-300">

                      {typeof item.speed_mbps === "number" &&
                      item.speed_mbps > 0
                        ? `${item.speed_mbps} Mbps`
                        : "--"}

                    </td>


                    {/* MTU */}

                    <td className="px-4 py-4 text-slate-300">

                      {item.mtu ?? "--"}

                    </td>

                  </tr>

                );
              })}


              {/* EMPTY STATE */}

              {filteredInterfaces.length === 0 && (

                <tr>

                  <td
                    colSpan={5}
                    className="p-10 text-center text-slate-500"
                  >

                    <Search className="mx-auto mb-3 h-7 w-7 text-slate-600" />

                    {loading
                      ? "Loading network interfaces..."
                      : interfaces.length === 0
                      ? "No network interfaces available."
                      : "No matching interfaces found."}

                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        <p className="mt-4 text-xs text-slate-500">

          Interface status indicates the adapter's reported
          operational state, not internet connectivity.
          Link speed is not actual network throughput.

        </p>

      </div>

    </section>
  );
}


// ==========================================
// OPTIMIZED EXPORT
// ==========================================

export default memo(SystemPanel);
