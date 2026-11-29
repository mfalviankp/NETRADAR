import axios from 'axios'

const api = axios.create({
  baseURL: 'http://127.0.0.1:8000',
  timeout: 5000,
})

export interface SystemInfo {
  hostname: string
  operating_system: string
  os_version: string
  architecture: string
  cpu_usage: number
  memory_usage: number
}

export interface NetworkInterface {
  interface: string
  is_up: boolean | null
  speed_mbps: number | null
  mtu: number | null
  addresses: {
    family: string
    address: string
    netmask: string | null
  }[]
}

export const getHealth = async () => {
  const response = await api.get('/api/health')
  return response.data
}

export const getSystemInfo = async (): Promise<SystemInfo> => {
  const response = await api.get('/api/system')
  return response.data
}

export const getNetworkInterfaces = async (): Promise<NetworkInterface[]> => {
  const response = await api.get('/api/network/interfaces')
  return response.data.interfaces
}

export interface WifiInfo {
  status: string
  connected: boolean | null
  interface?: string
  adapter?: string
  mac_address?: string
  ssid?: string
  bssid?: string
  band?: string
  channel?: number
  radio_type?: string
  network_type?: string
  authentication?: string
  encryption?: string
  connection_mode?: string
  receive_rate_mbps?: number
  transmit_rate_mbps?: number
  signal_strength?: number
  rssi_dbm?: number
  timestamp: string
  error?: string
}

export interface NetworkConfiguration {
  status: string
  interface?: string
  interface_index?: number
  adapter?: string
  ipv4_address?: string
  prefix_length?: number
  gateway?: string[]
  dns_servers?: string[]
  ip_assignment?: string
  subnet_mask?: string
  network_address?: string
  broadcast_address?: string
  cidr?: string
  total_addresses?: number
  timestamp: string
  error?: string
}

export const getWifiInfo = async (): Promise<WifiInfo> => {
  const response = await api.get('/api/network/wifi', {
    timeout: 15000,
  })
  return response.data
}

export const getNetworkConfiguration =
  async (): Promise<NetworkConfiguration> => {
    const response = await api.get(
      '/api/network/configuration',
      { timeout: 30000 }
    )
    return response.data
  }
