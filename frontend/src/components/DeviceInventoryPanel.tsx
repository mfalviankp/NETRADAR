import {
  memo,
  useMemo,
  useState,
  useCallback,
} from "react";

import {
  Network,
  Router,
  Laptop,
  Monitor,
  Search,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Clock,
  Activity,
  Info,
} from "lucide-react";

import NetworkTopologyPanel from "./NetworkTopologyPanel";

import { usePolling } from "../hooks/usePolling";

import {
  getNetworkDevices,
  DiscoverySessionError,
} from "../services/analyzerApi";

import type {
  DeviceRole,
} from "../services/analyzerApi";

// ==========================================
// TYPES
// ==========================================

interface DeviceInventoryProps {
  networkIdentity: string;
}

interface ActiveDeviceInventoryProps
  extends DeviceInventoryProps {

  onSessionInvalid: (message: string) => void;

}

// ==========================================
// CONFIGURATION
// ==========================================

const REFRESH_INTERVAL = 35000;

const ROLE_FILTERS = [
  { value: "all", label: "All Devices" },
  { value: "gateway", label: "Gateway" },
  { value: "local", label: "Local Device" },
  { value: "neighbor", label: "Neighbors" },
];

// ==========================================
// FORMATTING UTILITIES
// ==========================================

function format(value: unknown): string {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "--";
  }

  return String(value);

}

function formatTime(value?: string): string {

  if (!value) return "--";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "--"
    : date.toLocaleTimeString("id-ID");

}

function getRoleLabel(role: DeviceRole): string {

  switch (role) {

    case "gateway":
      return "Default Gateway";

    case "local":
      return "This Device";

    default:
      return "Neighbor";

  }

}

function getRoleIcon(role: DeviceRole) {

  switch (role) {

    case "gateway":
      return Router;

    case "local":
      return Laptop;

    default:
      return Network;

  }

}

function getRoleColor(role: DeviceRole): string {

  switch (role) {

    case "gateway":
      return "bg-emerald-500/10 text-emerald-400";

    case "local":
      return "bg-violet-500/10 text-violet-400";

    default:
      return "bg-blue-500/10 text-blue-400";

  }

}

function getStateColor(state: string): string {

  switch (state) {

    case "Reachable":
      return "bg-emerald-500/10 text-emerald-400";

    case "Local":
      return "bg-cyan-500/10 text-cyan-400";

    case "Stale":
      return "bg-amber-500/10 text-amber-400";

    case "Delay":
    case "Probe":
      return "bg-blue-500/10 text-blue-400";

    case "Unreachable":
    case "Incomplete":
      return "bg-red-500/10 text-red-400";

    default:
      return "bg-slate-800 text-slate-400";

  }

}

// ==========================================
// ACTIVE DEVICE INVENTORY
// ==========================================

function ActiveDeviceInventory({
  networkIdentity,
  onSessionInvalid,
}: ActiveDeviceInventoryProps) {

  const [search, setSearch] = useState("");

  const [roleFilter, setRoleFilter] =
    useState("all");

  const [stateFilter, setStateFilter] =
    useState("all");

  // ========================================
  // NETWORK-BOUND API LOADER
  // ========================================

  const loadDevices = useCallback(
    (signal: AbortSignal) =>
      getNetworkDevices(
        networkIdentity,
        signal
      ),
    [networkIdentity]
  );

  // ========================================
  // DISCOVERY ERROR HANDLER
  // ========================================

  const handlePollingError = useCallback(
    (error: unknown): boolean => {

      if (
        error instanceof DiscoverySessionError
      ) {

        // Terminate an invalid discovery session.

        onSessionInvalid(error.message);

        return true;

      }

      // Transient errors can be retried.

      return false;

    },
    [onSessionInvalid]
  );

  // ========================================
  // OPTIMIZED POLLING
  // ========================================

  const {
    data,
    loading,
    error,
  } = usePolling(
    loadDevices,
    REFRESH_INTERVAL,
    {
      pauseWhenHidden: true,
      onError: handlePollingError,
    }
  );

  // ========================================
  // DATA VALIDATION
  // ========================================

  const available =
    !error &&
    (
      data?.status === "success" ||
      data?.status === "partial"
    );

  const inventory = available ? data : null;

  const summary = inventory?.summary;

  const network = inventory?.network;

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  const filteredDevices = useMemo(() => {

    const query = search.trim().toLowerCase();

    return (inventory?.devices ?? [])
      .filter((device) => {

        const matchesSearch = [
          device.ip_address,
          device.mac_address ?? "",
          device.role,
          getRoleLabel(device.role),
          device.state,
        ].some((value) =>
          value.toLowerCase().includes(query)
        );

        const matchesRole =
          roleFilter === "all" ||
          device.role === roleFilter;

        const matchesState =
          stateFilter === "all" ||
          device.state === stateFilter;

        return (
          matchesSearch &&
          matchesRole &&
          matchesState
        );

      });

  }, [
    inventory,
    search,
    roleFilter,
    stateFilter,
  ]);

  const availableStates = useMemo(() => {

    return Array.from(
      new Set(
        (inventory?.devices ?? []).map(
          (device) => device.state
        )
      )
    ).sort();

  }, [inventory]);

  // ========================================
  // SUMMARY METRICS
  // ========================================

  const metrics = [
    {
      label: "Inventory Entries",
      value: summary?.total_devices,
      icon: Network,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
    },
    {
      label: "Default Gateway",
      value: summary?.gateways,
      icon: Router,
      color: "text-emerald-400",
      background: "bg-emerald-500/10",
    },
    {
      label: "Local Device",
      value: summary?.local_devices,
      icon: Laptop,
      color: "text-violet-400",
      background: "bg-violet-500/10",
    },
    {
      label: "Other Neighbors",
      value: summary?.neighbors,
      icon: Monitor,
      color: "text-blue-400",
      background: "bg-blue-500/10",
    },
  ];

  // ========================================
  // NETWORK CONFIGURATION
  // ========================================

  const configuration = [
    {
      label: "Interface",
      value: network?.interface,
    },
    {
      label: "Interface Index",
      value: network?.interface_index,
    },
    {
      label: "Local IPv4 Address",
      value: network?.local_ip,
    },
    {
      label: "Default Gateway",
      value: network?.gateway,
    },
    {
      label: "Network CIDR",
      value: network?.cidr,
    },
    {
      label: "Subnet Mask",
      value: network?.subnet_mask,
    },
    {
      label: "Network Address",
      value: network?.network_address,
    },
    {
      label: "Broadcast Address",
      value: network?.broadcast_address,
    },
  ];

  // ========================================
  // NEIGHBOR STATE DISTRIBUTION
  // ========================================

  const totalNeighbors =
    summary?.neighbors ?? 0;

  const neighborStates = [
    {
      label: "Reachable",
      count: summary?.reachable_neighbors,
      color: "#22c55e",
    },
    {
      label: "Stale",
      count: summary?.stale_neighbors,
      color: "#fbbf24",
    },
    {
      label: "Other States",
      count: summary?.other_neighbors,
      color: "#64748b",
    },
  ];

  // ========================================
  // DISCOVERY STATUS
  // ========================================

  const status = loading
    ? "Collecting..."
    : error
    ? "Reconnecting..."
    : data?.status === "success"
    ? "Operational"
    : data?.status === "partial"
    ? "Partial Results"
    : "Unavailable";

  const statusColor =
    status === "Operational"
      ? "bg-emerald-500/10 text-emerald-400"
      : loading ||
        error ||
        status === "Partial Results"
      ? "bg-amber-500/10 text-amber-400"
      : "bg-red-500/10 text-red-400";

  return (
    <div className="min-w-0 space-y-5">

      {/* DISCOVERY STATUS */}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#101827] p-4">

        <div className="flex items-center gap-2 text-sm text-slate-400">

          <ShieldCheck className="h-5 w-5 text-cyan-400" />

          Passive Neighbor Cache Discovery

        </div>

        <span
          role="status"
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium ${statusColor}`}
        >

          <span className="h-2 w-2 rounded-full bg-current" />

          {status}

        </span>

      </div>

      {/* ERROR HANDLING */}

      {!loading &&
        (!available || data?.status === "partial") && (

          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-400"
          >

            <AlertTriangle className="h-5 w-5 shrink-0" />

            <div>

              <p className="font-medium">

                {error
                  ? "Device inventory connection interrupted"
                  : "Device inventory information"}

              </p>

              <p className="mt-2 text-xs leading-relaxed">

                {error
                  ? "The API request failed. Previous inventory data has been hidden. NETRADAR will retry automatically."
                  : data?.message ??
                    "Device inventory is currently unavailable."}

              </p>

            </div>

          </div>

      )}

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {metrics.map((metric) => {

          const Icon = metric.icon;

          return (

            <div
              key={metric.label}
              className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5"
            >

              <div className={`mb-4 inline-flex rounded-xl p-3 ${metric.background}`}>

                <Icon className={`h-5 w-5 ${metric.color}`} />

              </div>

              <p className="text-sm text-slate-400">
                {metric.label}
              </p>

              <p className={`mt-2 text-3xl font-bold ${metric.color}`}>
                {format(metric.value)}
              </p>

            </div>

          );

        })}

      </div>

      {/* NETWORK CONFIGURATION */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-cyan-500/10 p-3">

            <Router className="h-5 w-5 text-cyan-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">
              Network Configuration
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Current inventory subnet configuration
            </p>

          </div>

        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">

          {configuration.map((item) => (

            <div
              key={item.label}
              className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4"
            >

              <p className="text-xs text-slate-500">
                {item.label}
              </p>

              <p className="mt-2 break-all font-mono text-sm font-semibold text-slate-200">
                {format(item.value)}
              </p>

            </div>

          ))}

        </div>

      </div>

      {/* NETWORK TOPOLOGY */}

      <NetworkTopologyPanel inventory={inventory} />

      {/* DEVICE INVENTORY TABLE */}

      <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

          <div>

            <h3 className="font-semibold text-white">
              Device Inventory
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Local configuration and observed IPv4 neighbors
            </p>

          </div>

          <span className="rounded-full bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-400">

            {available
              ? `${filteredDevices.length} of ${summary?.total_devices ?? 0} entries`
              : "-- entries"}

          </span>

        </div>

        {/* SEARCH AND STATE FILTER */}

        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">

          <div className="relative md:col-span-2">

            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

            <input
              type="search"
              aria-label="Search devices"
              placeholder="Search IP, MAC address or role..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              className="w-full rounded-xl border border-slate-800 bg-[#080e19] py-3 pl-10 pr-4 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-cyan-500/50"
            />

          </div>

          <select
            aria-label="Filter neighbor state"
            value={stateFilter}
            onChange={(event) =>
              setStateFilter(event.target.value)
            }
            className="w-full rounded-xl border border-slate-800 bg-[#080e19] px-4 py-3 text-sm text-slate-300 outline-none focus:border-cyan-500/50"
          >

            <option value="all">
              All States
            </option>

            {Array.from(
              new Set([
                ...availableStates,
                ...(stateFilter !== "all"
                  ? [stateFilter]
                  : []),
              ])
            ).map((state) => (

              <option
                key={state}
                value={state}
              >
                {state}
              </option>

            ))}

          </select>

        </div>

        {/* ROLE FILTER */}

        <div
          role="group"
          aria-label="Filter device role"
          className="mb-5 flex flex-wrap gap-2"
        >

          {ROLE_FILTERS.map((item) => (

            <button
              type="button"
              key={item.value}
              aria-pressed={
                roleFilter === item.value
              }
              onClick={() =>
                setRoleFilter(item.value)
              }
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                roleFilter === item.value
                  ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
                  : "border-slate-800 bg-[#080e19] text-slate-400 hover:text-white"
              }`}
            >

              {item.label}

            </button>

          ))}

        </div>

        {/* DEVICE TABLE */}

        <div className="overflow-x-auto rounded-xl border border-slate-800">

          <table className="w-full min-w-[780px] text-left text-sm">

            <thead className="bg-[#080e19] text-xs text-slate-500">

              <tr>
                <th className="px-4 py-4">Device Role</th>
                <th className="px-4 py-4">IP Address</th>
                <th className="px-4 py-4">MAC Address</th>
                <th className="px-4 py-4">State</th>
                <th className="px-4 py-4">Interface</th>
                <th className="px-4 py-4">Source</th>
              </tr>

            </thead>

            <tbody className="divide-y divide-slate-800">

              {filteredDevices.map((device) => {

                const Icon =
                  getRoleIcon(device.role);

                return (

                  <tr
                    key={`${device.interface}-${device.ip_address}`}
                    className="transition-colors hover:bg-slate-800/40"
                  >

                    <td className="px-4 py-4">

                      <div className="flex items-center gap-3">

                        <div className={`shrink-0 rounded-lg p-2 ${getRoleColor(device.role)}`}>

                          <Icon className="h-5 w-5" />

                        </div>

                        <span className="whitespace-nowrap font-medium text-slate-200">

                          {getRoleLabel(device.role)}

                        </span>

                      </div>

                    </td>

                    <td className="px-4 py-4 font-mono text-cyan-400">
                      {device.ip_address}
                    </td>

                    <td className="px-4 py-4 font-mono text-xs text-slate-400">
                      {format(device.mac_address)}
                    </td>

                    <td className="px-4 py-4">

                      <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs ${getStateColor(device.state)}`}>

                        <span className="h-1.5 w-1.5 rounded-full bg-current" />

                        {device.state}

                      </span>

                    </td>

                    <td className="px-4 py-4 text-slate-400">
                      {device.interface}
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-500">

                      {device.source === "neighbor_cache"
                        ? "Neighbor Cache"
                        : device.source === "local_configuration"
                        ? "Local Configuration"
                        : device.source}

                    </td>

                  </tr>

                );

              })}

              {filteredDevices.length === 0 && (

                <tr>

                  <td
                    colSpan={6}
                    className="p-10 text-center"
                  >

                    <Network className="mx-auto mb-3 h-8 w-8 text-slate-600" />

                    <p className="text-sm font-medium text-slate-300">

                      {loading
                        ? "Collecting network inventory..."
                        : !available
                        ? "Device inventory unavailable"
                        : "No matching devices"}

                    </p>

                    <p className="mt-2 text-xs text-slate-500">

                      {available
                        ? "Try changing the search or filters."
                        : "NETRADAR will retry automatically."}

                    </p>

                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* NEIGHBOR STATE DISTRIBUTION */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-amber-500/10 p-3">

            <Activity className="h-5 w-5 text-amber-400" />

          </div>

          <div>

            <h3 className="font-semibold text-white">

              Neighbor State Distribution

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Excludes local device and gateway

            </p>

          </div>

        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

          {neighborStates.map((item) => (

            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-[#080e19] p-4"
            >

              <div className="flex items-center gap-2">

                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: item.color,
                  }}
                />

                <p className="text-xs text-slate-400">

                  {item.label}

                </p>

              </div>

              <p
                className="mt-3 text-2xl font-bold"
                style={{ color: item.color }}
              >

                {format(item.count)}

              </p>

            </div>

          ))}

        </div>

        <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-slate-800">

          {neighborStates.map((item) => (

            <div
              key={item.label}
              title={`${item.label}: ${format(item.count)}`}
              className="h-full transition-all duration-500"
              style={{
                backgroundColor: item.color,

                width: `${
                  totalNeighbors > 0
                    ? ((item.count ?? 0) /
                        totalNeighbors) * 100
                    : 0
                }%`,
              }}
            />

          ))}

        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">

          Reachable means recently confirmed by Windows.
          Stale means reachability has not been recently
          reconfirmed. These states are not continuous
          online or offline measurements.

        </p>

      </div>

      {/* DISCOVERY INFORMATION */}

      <div className="flex items-start gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">

        <Info className="h-5 w-5 shrink-0 text-cyan-400" />

        <div>

          <p className="text-sm font-medium text-cyan-400">

            Passive Discovery Information

          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-400">

            NETRADAR reads existing Windows neighbor
            cache entries without performing an active
            subnet scan. Inventory entries do not
            represent all connected physical devices.
            Device type and ownership are not verified.

          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-500">

            Discovery requests are checked against the
            observed wireless network identity before
            collection. Invalid discovery sessions are
            automatically stopped.

            Network identity validation is not
            user authentication.

          </p>

        </div>

      </div>

      {/* COLLECTION METADATA */}

      <footer className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#101827] p-4 text-xs text-slate-500">

        <div className="flex items-center gap-2">

          <RefreshCw className="h-4 w-4 text-cyan-400" />

          Auto refresh: 35s after request

        </div>

        <div className="flex items-center gap-2">

          <Clock className="h-4 w-4 text-blue-400" />

          Last collected: {formatTime(inventory?.timestamp)}

        </div>

        <span className="rounded-lg bg-slate-800 px-3 py-1.5">

          {inventory?.cache?.cached === true
            ? "API cache hit"
            : inventory?.cache?.cached === false
            ? "New collector result"
            : "Cache unavailable"}

        </span>

        <span>

          Cache TTL: {inventory?.cache?.ttl_seconds ?? "--"}s

        </span>

        <span className="text-cyan-400">

          Background polling paused

        </span>

      </footer>

    </div>
  );

}

// ==========================================
// MAIN DEVICE INVENTORY PANEL
// ==========================================

function DeviceInventoryPanel({
  networkIdentity,
}: DeviceInventoryProps) {

  const [enabled, setEnabled] =
    useState(false);

  const [sessionError, setSessionError] =
    useState<string | null>(null);

  // ========================================
  // START DISCOVERY
  // ========================================

  const startDiscovery = useCallback(() => {

    setSessionError(null);

    setEnabled(true);

  }, []);

  // ========================================
  // STOP DISCOVERY
  // ========================================

  const stopDiscovery = useCallback(() => {

    setEnabled(false);

    setSessionError(null);

  }, []);

  // ========================================
  // INVALID SESSION HANDLER
  // ========================================

  const handleSessionInvalid = useCallback(
    (message: string) => {

      setEnabled(false);

      setSessionError(message);

    },
    []
  );

  return (

    <div className="min-w-0 space-y-5">

      {/* MAIN HEADER */}

      <header className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex min-w-0 items-center gap-3">

            <div className="shrink-0 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

              <Network className="h-6 w-6 text-cyan-400" />

            </div>

            <div className="min-w-0">

              <h2 className="text-xl font-semibold text-white">

                Network Devices

              </h2>

              <p className="mt-1 text-sm text-slate-400">

                Local network inventory and
                passive device discovery

              </p>

            </div>

          </div>

          <button
            type="button"
            onClick={
              enabled
                ? stopDiscovery
                : startDiscovery
            }
            className={`rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
              enabled
                ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                : "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
            }`}
          >

            {enabled
              ? "Stop Discovery"
              : "Start Authorized Discovery"}

          </button>

        </div>

      </header>

      {/* INVALID DISCOVERY SESSION */}

      {sessionError && !enabled && (

        <div
          role="alert"
          className="flex items-start gap-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5"
        >

          <div className="shrink-0 rounded-xl bg-amber-500/10 p-3">

            <ShieldAlert className="h-6 w-6 text-amber-400" />

          </div>

          <div>

            <h3 className="font-semibold text-amber-400">

              Discovery session stopped

            </h3>

            <p className="mt-2 text-sm leading-relaxed text-slate-300">

              {sessionError}

            </p>

            <p className="mt-3 text-xs leading-relaxed text-slate-500">

              Previous inventory and topology have been
              cleared. Verify your current network and
              permission before starting discovery again.

            </p>

          </div>

        </div>

      )}

      {/* DISCOVERY LIFECYCLE */}

      {enabled ? (

        <ActiveDeviceInventory
          networkIdentity={networkIdentity}
          onSessionInvalid={handleSessionInvalid}
        />

      ) : (

        <div className="rounded-2xl border border-slate-800 bg-[#101827] p-6">

          <ShieldCheck className="mb-4 h-8 w-8 text-cyan-400" />

          <h3 className="font-semibold text-white">

            Device discovery is paused

          </h3>

          <p className="mt-2 text-sm leading-relaxed text-slate-400">

            Start discovery only on a network you own
            or have permission to monitor. Starting
            discovery reads the local Windows neighbor
            cache without active scanning.

          </p>

          <div className="mt-4 border-t border-slate-800 pt-4 text-xs text-slate-500">

            No device inventory polling is scheduled
            by this panel while discovery is paused.

          </div>

        </div>

      )}

    </div>

  );

}

export default memo(DeviceInventoryPanel);
