import { memo, useState } from "react";

import {
  Network,
  Router,
  Laptop,
  Wifi,
  Info,
  MousePointer2,
} from "lucide-react";

import type {
  NetworkDevice,
  DeviceDiscoveryResponse,
} from "../services/analyzerApi";


// ==========================================
// TYPES
// ==========================================

interface NetworkTopologyProps {
  inventory: DeviceDiscoveryResponse | null;
}


// ==========================================
// UTILITIES
// ==========================================

function getDeviceLabel(device: NetworkDevice) {

  switch (device.role) {

    case "gateway":
      return "Default Gateway";

    case "local":
      return "This Device";

    default:
      return "Network Neighbor";
  }
}


function getDeviceIcon(device: NetworkDevice) {

  switch (device.role) {

    case "gateway":
      return Router;

    case "local":
      return Laptop;

    default:
      return Network;
  }
}


function getStateColor(state: string) {

  switch (state) {

    case "Reachable":
      return "#22c55e";

    case "Local":
      return "#22d3ee";

    case "Stale":
      return "#fbbf24";

    case "Delay":
    case "Probe":
      return "#60a5fa";

    case "Unreachable":
    case "Incomplete":
      return "#ef4444";

    default:
      return "#64748b";
  }
}


function getDeviceKey(device: NetworkDevice) {

  return `${device.interface}-${device.ip_address}`;
}


// ==========================================
// TOPOLOGY DEVICE NODE
// ==========================================

function DeviceNode({
  device,
  selected,
  onSelect,
}: {
  device: NetworkDevice;
  selected: boolean;
  onSelect: () => void;
}) {

  const Icon = getDeviceIcon(device);

  const color = getStateColor(device.state);

  return (

    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`group relative flex w-full min-w-0 flex-col items-center rounded-2xl border p-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
        selected
          ? "border-cyan-400 bg-cyan-500/10"
          : "border-slate-800 bg-[#080e19] hover:border-cyan-500/40"
      }`}
    >

      <div
        className="absolute right-3 top-3 h-2 w-2 rounded-full"
        style={{ backgroundColor: color }}
      />

      <div
        className="mb-3 rounded-xl p-3"
        style={{
          backgroundColor: `${color}18`,
          color,
        }}
      >

        <Icon className="h-7 w-7" />

      </div>

      <p className="text-sm font-semibold text-slate-200">

        {getDeviceLabel(device)}

      </p>

      <p className="mt-2 break-all font-mono text-xs text-slate-400">

        {device.ip_address}

      </p>

      <span
        className="mt-3 rounded-lg px-3 py-1 text-xs"
        style={{
          color,
          backgroundColor: `${color}18`,
        }}
      >

        {device.state}

      </span>

    </button>

  );
}


// ==========================================
// MAIN NETWORK TOPOLOGY PANEL
// ==========================================

function NetworkTopologyPanel({
  inventory,
}: NetworkTopologyProps) {

  const [selectedKey, setSelectedKey] =
    useState<string | null>(null);


  // ========================================
  // DATA VALIDATION
  // ========================================

  const available =
    inventory?.status === "success" ||
    inventory?.status === "partial";

  const network = available
    ? inventory.network
    : null;

  const devices = available
    ? inventory.devices
    : [];


  // ========================================
  // DEVICE GROUPING
  // ========================================

  const gateways = devices.filter(
    (device) => device.role === "gateway"
  );

  const localDevices = devices.filter(
    (device) => device.role === "local"
  );

  const neighbors = devices.filter(
    (device) => device.role === "neighbor"
  );

  const endpoints = [
    ...localDevices,
    ...neighbors,
  ];


  // ========================================
  // SELECTED DEVICE
  // ========================================

  const selectedDevice =
    devices.find(
      (device) =>
        getDeviceKey(device) === selectedKey
    ) ?? null;

  const SelectedIcon = selectedDevice
    ? getDeviceIcon(selectedDevice)
    : MousePointer2;


  // ========================================
  // NODE RENDERER
  // ========================================

  function renderNode(device: NetworkDevice) {

    const key = getDeviceKey(device);

    return (

      <DeviceNode
        key={key}
        device={device}
        selected={
          selectedDevice !== null &&
          selectedKey === key
        }
        onSelect={() => setSelectedKey(key)}
      />

    );
  }


  return (

    <div className="min-w-0 space-y-5 rounded-2xl border border-slate-800 bg-[#101827] p-5">


      {/* ======================================
          TOPOLOGY HEADER
      ====================================== */}

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div className="flex min-w-0 items-center gap-3">

          <div className="shrink-0 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

            <Network className="h-6 w-6 text-cyan-400" />

          </div>

          <div className="min-w-0">

            <h3 className="text-lg font-semibold text-white">

              Network Topology

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Interactive logical network visualization

            </p>

          </div>

        </div>

        <span className="rounded-lg bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-400">

          Shared inventory data

        </span>

      </header>


      {/* ======================================
          UNAVAILABLE STATE
      ====================================== */}

      {!available || !network ? (

        <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-6 text-center">

          <Network className="mb-4 h-9 w-9 text-slate-600" />

          <p className="font-medium text-slate-300">

            Network topology unavailable

          </p>

          <p className="mt-2 text-xs text-slate-500">

            Waiting for valid device inventory data.

          </p>

        </div>

      ) : (

        <>


          {/* ==================================
              TOPOLOGY SUMMARY
          ================================== */}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

            {[
              {
                label: "Inventory Nodes",
                value: devices.length,
              },
              {
                label: "Default Gateways",
                value: gateways.length,
              },
              {
                label: "Other Neighbors",
                value: neighbors.length,
              },
            ].map((item) => (

              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-[#080e19] p-4"
              >

                <p className="text-xs text-slate-500">

                  {item.label}

                </p>

                <p className="mt-2 text-2xl font-bold text-cyan-400">

                  {item.value}

                </p>

              </div>

            ))}

          </div>


          {/* ==================================
              TOPOLOGY CANVAS
          ================================== */}

          <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-[#080e19] p-4 sm:p-6">


            {/* DEFAULT GATEWAY */}

            <div className="mx-auto grid w-full max-w-xs gap-3">

              {gateways.length > 0 ? (

                gateways.map(renderNode)

              ) : (

                <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center">

                  <Router className="mx-auto mb-2 h-6 w-6 text-slate-600" />

                  <p className="text-sm text-slate-400">

                    No gateway identified

                  </p>

                </div>

              )}

            </div>


            {/* LOGICAL CONNECTION */}

            <div
              aria-hidden="true"
              className="mx-auto h-10 w-px border-l border-dashed border-slate-600"
            />


            {/* LOCAL NETWORK */}

            <div className="mx-auto max-w-sm rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-5 text-center">

              <Wifi className="mx-auto mb-3 h-7 w-7 text-cyan-400" />

              <p className="font-semibold text-white">

                Local Network

              </p>

              <p className="mt-2 break-all font-mono text-lg font-bold text-cyan-400">

                {network.cidr}

              </p>

              <p className="mt-2 text-xs text-slate-500">

                Interface: {network.interface}

              </p>

            </div>


            {/* ENDPOINT GROUP */}

            <div
              aria-hidden="true"
              className="mx-auto h-10 w-px border-l border-dashed border-slate-600"
            />

            <div className="rounded-xl border border-dashed border-slate-700 p-4">

              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">

                  Local subnet inventory

                </p>

                <span className="text-xs text-cyan-400">

                  {endpoints.length} entries

                </span>

              </div>

              {endpoints.length > 0 ? (

                <div className="grid max-h-[600px] grid-cols-1 gap-4 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">

                  {endpoints.map(renderNode)}

                </div>

              ) : (

                <p className="p-6 text-center text-sm text-slate-500">

                  No endpoint observations available.

                </p>

              )}

            </div>


            {/* TOPOLOGY LEGEND */}

            <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs text-slate-500">

              {[
                { label: "Reachable", color: "#22c55e" },
                { label: "Local", color: "#22d3ee" },
                { label: "Stale", color: "#fbbf24" },
                { label: "Other", color: "#64748b" },
              ].map((item) => (

                <span
                  key={item.label}
                  className="flex items-center gap-2"
                >

                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: item.color,
                    }}
                  />

                  {item.label}

                </span>

              ))}

            </div>

          </div>


          {/* ==================================
              SELECTED DEVICE DETAILS
          ================================== */}

          <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

            <div className="mb-5 flex items-center gap-3">

              <div className="rounded-xl bg-cyan-500/10 p-3">

                <SelectedIcon className="h-6 w-6 text-cyan-400" />

              </div>

              <div>

                <h4 className="font-semibold text-white">

                  Selected Device Details

                </h4>

                <p className="mt-1 text-xs text-slate-500">

                  {selectedDevice
                    ? getDeviceLabel(selectedDevice)
                    : "Select a topology node"}

                </p>

              </div>

            </div>

            {selectedDevice ? (

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                {[
                  {
                    label: "IP Address",
                    value: selectedDevice.ip_address,
                  },
                  {
                    label: "MAC Address",
                    value:
                      selectedDevice.mac_address ?? "--",
                  },
                  {
                    label: "Device Role",
                    value: getDeviceLabel(selectedDevice),
                  },
                  {
                    label: "Neighbor State",
                    value: selectedDevice.state,
                  },
                  {
                    label: "Interface",
                    value: selectedDevice.interface,
                  },
                  {
                    label: "Data Source",
                    value:
                      selectedDevice.source === "neighbor_cache"
                        ? "Neighbor Cache"
                        : selectedDevice.source === "local_configuration"
                        ? "Local Configuration"
                        : selectedDevice.source,
                  },
                ].map((item) => (

                  <div
                    key={item.label}
                    className="min-w-0 rounded-xl border border-slate-800 bg-[#101827] p-4"
                  >

                    <p className="text-xs text-slate-500">

                      {item.label}

                    </p>

                    <p className="mt-2 break-all font-mono text-sm font-semibold text-slate-200">

                      {item.value}

                    </p>

                  </div>

                ))}

              </div>

            ) : (

              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center">

                <MousePointer2 className="mx-auto mb-3 h-7 w-7 text-slate-600" />

                <p className="text-sm text-slate-400">

                  Click a device node to view its information.

                </p>

              </div>

            )}

          </div>

        </>

      )}


      {/* ======================================
          TOPOLOGY LIMITATIONS
      ====================================== */}

      <div className="flex items-start gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">

        <Info className="h-5 w-5 shrink-0 text-cyan-400" />

        <div>

          <p className="text-sm font-medium text-cyan-400">

            Logical Network Topology

          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-400">

            This visualization represents logical subnet
            relationships based on local configuration
            and passive neighbor cache observations.

            Physical links, device ownership, complete
            network membership and actual forwarding
            paths are not verified.

          </p>

        </div>

      </div>

    </div>

  );
}

export default memo(NetworkTopologyPanel);
