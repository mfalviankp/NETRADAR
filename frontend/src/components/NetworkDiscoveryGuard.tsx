import { memo } from "react";

import {
  Network,
  Wifi,
  WifiOff,
  ShieldCheck,
} from "lucide-react";

import DeviceInventoryPanel from "./DeviceInventoryPanel";

import type {
  WifiInfo,
} from "../services/api";

import type {
  PollingResult,
} from "../hooks/usePolling";

// ==========================================
// TYPES
// ==========================================

interface NetworkDiscoveryGuardProps {
  wifiResult: PollingResult<WifiInfo>;
}

// ==========================================
// NETWORK IDENTITY
// ==========================================

function getNetworkIdentity(
  wifi: WifiInfo | null
): string | null {

  if (
    !wifi ||
    wifi.connected !== true ||
    wifi.status === "unavailable"
  ) {
    return null;
  }

  const interfaceName =
    typeof wifi.interface === "string"
      ? wifi.interface.trim()
      : "";

  const ssid =
    typeof wifi.ssid === "string"
      ? wifi.ssid.trim()
      : "";

  const bssid =
    typeof wifi.bssid === "string"
      ? wifi.bssid
          .trim()
          .toLowerCase()
          .replace(/-/g, ":")
      : "";

  // Require complete network identity.

  if (
    !interfaceName ||
    !ssid ||
    !bssid
  ) {
    return null;
  }

  // Validate BSSID.

  if (
    !/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/.test(bssid) ||
    bssid === "00:00:00:00:00:00"
  ) {
    return null;
  }

  // Reject multicast and broadcast BSSIDs.

  if (parseInt(bssid.split(":")[0], 16) & 1) {
    return null;
  }

  // Stable network identity.

  return JSON.stringify([
    interfaceName,
    ssid,
    bssid,
  ]);
}

// ==========================================
// NETWORK DISCOVERY GUARD
// ==========================================

function NetworkDiscoveryGuard({
  wifiResult,
}: NetworkDiscoveryGuardProps) {

  const {
    data,
    loading,
    error,
  } = wifiResult;

  // VALIDATE WIFI DATA

  const currentWifi =
    loading || error
      ? null
      : data;

  const networkIdentity =
    getNetworkIdentity(currentWifi);

  // ========================================
  // NETWORK UNAVAILABLE
  // ========================================

  if (!networkIdentity) {

    const message = loading
      ? "Waiting for Wi-Fi information."
      : error
      ? "Unable to retrieve Wi-Fi information."
      : data?.connected !== true
      ? "No active Wi-Fi connection detected."
      : "Network identity could not be verified.";

    return (
      <div className="min-w-0 space-y-5">

        <header className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

          <div className="flex items-center gap-3">

            <div className="shrink-0 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

              <Network className="h-6 w-6 text-cyan-400" />

            </div>

            <div>

              <h2 className="text-xl font-semibold text-white">
                Network Devices
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                Local network inventory and
                passive device discovery
              </p>

            </div>

          </div>

        </header>

        {/* DISCOVERY UNAVAILABLE */}

        <div
          role="status"
          className="rounded-2xl border border-amber-500/20 bg-[#101827] p-6"
        >

          <div className="mb-4 inline-flex rounded-xl bg-amber-500/10 p-3">

            <WifiOff className="h-7 w-7 text-amber-400" />

          </div>

          <h3 className="font-semibold text-white">
            Device discovery unavailable
          </h3>

          <p className="mt-2 text-sm text-slate-400">
            {message}
          </p>

          <p className="mt-3 text-xs leading-relaxed text-slate-500">

            Discovery requires an identifiable Wi-Fi
            connection. Previous device inventory and
            topology are hidden.

          </p>

        </div>

      </div>
    );
  }

  // ========================================
  // VALID NETWORK IDENTITY
  // ========================================

  return (
    <div className="min-w-0 space-y-5">

      {/* NETWORK IDENTITY INFORMATION */}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-cyan-500/20 bg-[#101827] p-4">

        <div className="flex min-w-0 items-center gap-3">

          <div className="shrink-0 rounded-lg bg-cyan-500/10 p-2">

            <Wifi className="h-5 w-5 text-cyan-400" />

          </div>

          <div className="min-w-0">

            <p className="text-xs text-slate-500">
              Current Wireless Network
            </p>

            <p className="mt-1 break-all text-sm font-semibold text-slate-200">
              {currentWifi?.ssid}
            </p>

          </div>

        </div>

        <span className="inline-flex items-center gap-2 text-xs text-cyan-400">

          <ShieldCheck className="h-4 w-4" />

          Network Change Guard Active

        </span>

      </div>

      {/* NETWORK-BOUND DEVICE DISCOVERY */}

      <DeviceInventoryPanel
        key={networkIdentity}
        networkIdentity={networkIdentity}
      />

      {/* NETWORK CHANGE INFORMATION */}

      <div className="rounded-xl border border-slate-800 bg-[#101827] p-4">

        <p className="text-xs leading-relaxed text-slate-500">

          Device discovery automatically resets when
          a change in the observed wireless network
          identity is detected.

          Start discovery again only if you have
          permission to monitor the new network.

          The backend also checks the expected
          network identity before collecting inventory.

        </p>

      </div>

    </div>
  );
}

export default memo(NetworkDiscoveryGuard);
