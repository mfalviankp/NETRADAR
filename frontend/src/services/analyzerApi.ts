import axios from "axios";

// ==========================================
// ACCESS POINT TYPES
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
// SCAN SUMMARY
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
// API RESPONSE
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
// WIFI ANALYZER API
// ==========================================

const analyzerApi = axios.create({
  baseURL: "http://127.0.0.1:8000",
  timeout: 25000,
});

export async function getWifiAnalyzer():
  Promise<WifiAnalyzerResponse> {

  const response =
    await analyzerApi.get<WifiAnalyzerResponse>(
      "/api/analyzer/wifi"
    );

  return response.data;
}
