import axios from "axios";

// ==========================================
// WIFI ACCESS POINT TYPES
// ==========================================

export interface AccessPoint {
  bssid: string;
  signal_strength: number | null;
  signal_quality: string;
  radio_type: string | null;
  band: string | null;
  channel: number | null;
  connected_stations: number | null;
  channel_utilization_raw: number | null;
  channel_utilization_percent: number | null;
  medium_available_capacity: number | null;
}

// ==========================================
// WIFI NETWORK TYPES
// ==========================================

export interface WifiNetwork {
  ssid: string;
  hidden: boolean;
  interface: string | null;
  network_type: string | null;
  authentication: string | null;
  encryption: string | null;
  access_point_count: number;
  access_points: AccessPoint[];
}

// ==========================================
// WIFI SCAN SUMMARY
// ==========================================

export interface WifiScanSummary {
  total_networks: number;
  total_access_points: number;
  band_2_4_ghz: number;
  band_5_ghz: number;
  band_6_ghz: number;
  unknown_band: number;
  strongest_signal: number | null;
  average_signal: number | null;
}

// ==========================================
// CACHE METADATA
// ==========================================

export interface ScanCache {
  cached: boolean;
  age_seconds: number;
  ttl_seconds: number;
  remaining_seconds: number;
}

// ==========================================
// WIFI ANALYZER RESPONSE
// ==========================================

export interface WifiAnalyzerResponse {
  status: "success" | "partial" | "unavailable";
  message: string;
  interfaces: string[];
  summary: WifiScanSummary;
  networks: WifiNetwork[];
  timestamp: string;
  cache: ScanCache;
}

// ==========================================
// DEVICE DISCOVERY TYPES
// ==========================================

export type DeviceRole =
  | "gateway"
  | "local"
  | "neighbor";

export interface NetworkDevice {
  ip_address: string;
  mac_address: string | null;
  role: DeviceRole;
  state: string;
  interface: string;
  source: string;
}

// ==========================================
// LOCAL NETWORK INFORMATION
// ==========================================

export interface DiscoveryNetwork {
  interface: string;
  interface_index: number | null;
  local_ip: string;
  local_mac: string | null;
  gateway: string | null;
  cidr: string;
  subnet_mask: string;
  network_address: string;
  broadcast_address: string;
  prefix_length: number;
}

// ==========================================
// DEVICE DISCOVERY SUMMARY
// ==========================================

export interface DeviceDiscoverySummary {
  total_devices: number;
  local_devices: number;
  gateways: number;
  neighbors: number;
  reachable_neighbors: number;
  stale_neighbors: number;
  other_neighbors: number;
}

// ==========================================
// DEVICE DISCOVERY RESPONSE
// ==========================================

export interface DeviceDiscoveryResponse {
  status: "success" | "partial" | "unavailable";
  message: string;
  discovery_method: string;
  network: DiscoveryNetwork | null;
  summary: DeviceDiscoverySummary;
  devices: NetworkDevice[];
  timestamp: string;
  cache: ScanCache;
}

// ==========================================
// AXIOS CONFIGURATION
// ==========================================

const analyzerApi = axios.create({
  baseURL: "http://127.0.0.1:8000",
  timeout: 35000,
});

// ==========================================
// DISCOVERY SESSION ERROR
// ==========================================

export class DiscoverySessionError extends Error {

  readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number
  ) {

    super(message);

    this.name = "DiscoverySessionError";

    this.statusCode = statusCode;

  }

}

// ==========================================
// WIFI ANALYZER API
// ==========================================

export async function getWifiAnalyzer(
  signal?: AbortSignal
): Promise<WifiAnalyzerResponse> {

  const response =
    await analyzerApi.get<WifiAnalyzerResponse>(
      "/api/analyzer/wifi",
      {
        signal,
      }
    );

  return response.data;

}

// ==========================================
// NETWORK-AWARE DEVICE DISCOVERY API
// ==========================================

export async function getNetworkDevices(
  networkIdentity: string,
  signal?: AbortSignal
): Promise<DeviceDiscoveryResponse> {

  try {

    const response =
      await analyzerApi.get<DeviceDiscoveryResponse>(
        "/api/analyzer/devices",
        {
          timeout: 40000,

          signal,

          headers: {
            "X-Network-Identity":
              encodeURIComponent(networkIdentity),
          },
        }
      );

    return response.data;

  } catch (error) {

    if (axios.isAxiosError(error)) {

      const status = error.response?.status;

      if (status === 409) {

        throw new DiscoverySessionError(
          "Network identity changed or could not be verified. Start authorized discovery again.",
          409
        );

      }

      if (status === 400) {

        throw new DiscoverySessionError(
          "Invalid network identity. Restart authorized discovery.",
          400
        );

      }

      if (status === 401 || status === 403) {

        throw new DiscoverySessionError(
          "Device discovery request was not authorized.",
          status
        );

      }

    }

    // Transient errors are handled
    // by the reusable polling hook.

    throw error;

  }

}
