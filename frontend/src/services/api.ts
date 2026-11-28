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
