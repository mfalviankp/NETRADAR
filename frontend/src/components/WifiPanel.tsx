import { useEffect, useState } from 'react'

import {
  Wifi,
  Signal,
  Radio,
  RadioTower,
  ArrowDown,
  ArrowUp,
  ShieldCheck,
  Network,
} from 'lucide-react'

import {
  getWifiInfo,
  getNetworkConfiguration,
} from '../services/api'

// ==========================================
// AUTOMATIC DATA POLLING
// ==========================================

function usePolling<T>(
  loader: () => Promise<T>,
  interval: number
) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>

    const refresh = async () => {
      try {
        const result = await loader()

        if (active) {
          setData(result)
          setError(false)
        }
      } catch {
        if (active) {
          setData(null)
          setError(true)
        }
      } finally {
        if (active) {
          timer = setTimeout(refresh, interval)
        }
      }
    }

    refresh()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [loader, interval])

  return { data, error }
}

// ==========================================
// DATA FORMATTER
// ==========================================

function formatValue(
  value: string | number | null | undefined,
  unit = ''
) {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return '--'
  }

  return `${value}${unit}`
}

// ==========================================
// MAIN WIFI COMPONENT
// ==========================================

function WifiPanel() {

  // Wi-Fi information: refresh every 5 seconds
  const {
    data: wifi,
    error: wifiError,
  } = usePolling(getWifiInfo, 5000)

  // Network configuration: refresh every 20 seconds
  const {
    data: config,
    error: configError,
  } = usePolling(getNetworkConfiguration, 20000)

  const connected = wifi?.connected === true

  // Signal strength validation
  const signal =
    connected && wifi?.signal_strength != null
      ? Math.min(100, Math.max(0, wifi.signal_strength))
      : null

  // Signal strength color
  const signalColor =
    signal === null
      ? 'bg-slate-600'
      : signal >= 75
        ? 'bg-green-400'
        : signal >= 40
          ? 'bg-yellow-400'
          : 'bg-red-400'

  // Connection status
  const status =
    wifiError || wifi?.status === 'unavailable'
      ? 'Unavailable'
      : !wifi
        ? 'Loading'
        : wifi.connected === true
          ? 'Connected'
          : wifi.connected === false
            ? 'Disconnected'
            : 'Unknown'

  // Wi-Fi metric cards
  const metrics = [
    {
      name: 'RSSI',
      value: formatValue(wifi?.rssi_dbm, ' dBm'),
      icon: Signal,
    },
    {
      name: 'Frequency Band',
      value: formatValue(wifi?.band),
      icon: Radio,
    },
    {
      name: 'Channel',
      value: formatValue(wifi?.channel),
      icon: RadioTower,
    },
    {
      name: 'Receive Rate',
      value: formatValue(
        wifi?.receive_rate_mbps,
        ' Mbps'
      ),
      icon: ArrowDown,
    },
    {
      name: 'Transmit Rate',
      value: formatValue(
        wifi?.transmit_rate_mbps,
        ' Mbps'
      ),
      icon: ArrowUp,
    },
    {
      name: 'Security',
      value: formatValue(wifi?.authentication),
      icon: ShieldCheck,
    },
  ]

  // Wireless information
  const wirelessDetails = [
    ['SSID', wifi?.ssid],
    ['BSSID', wifi?.bssid],
    ['Interface', wifi?.interface],
    ['Wireless Adapter', wifi?.adapter],
    ['MAC Address', wifi?.mac_address],
    ['Radio Type', wifi?.radio_type],
    ['Encryption', wifi?.encryption],
    ['Network Type', wifi?.network_type],
    ['Connection Mode', wifi?.connection_mode],
  ]

  // IP configuration
  const networkDetails = [
    ['IPv4 Address', config?.ipv4_address],
    ['Default Gateway', config?.gateway?.join(', ')],
    ['DNS Server', config?.dns_servers?.join(', ')],
    ['Subnet Mask', config?.subnet_mask],
    ['Prefix Length', config?.prefix_length],
    ['Network Address', config?.network_address],
    ['Broadcast Address', config?.broadcast_address],
    ['CIDR', config?.cidr],
    ['IP Assignment', config?.ip_assignment],
    ['Total IP Addresses', config?.total_addresses],
    ['Interface Index', config?.interface_index],
  ]

  return (
    <section className="mt-8 space-y-5">

      {/* ======================================
          WI-FI CONNECTION HEADER
      ======================================= */}

      <div className="rounded-xl border border-slate-800
        bg-slate-900 p-6">

        <div className="flex flex-wrap items-center
          justify-between gap-4">

          <div className="flex items-center gap-4">

            <Wifi className="h-10 w-10 text-cyan-400" />

            <div>

              <h2 className="text-xl font-bold">
                Wi-Fi Intelligence
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                {connected
                  ? wifi?.ssid ?? 'Unknown SSID'
                  : 'Wireless connection monitoring'}
              </p>

            </div>

          </div>

          <span className={`inline-flex items-center
            gap-2 rounded-full px-4 py-2
            text-sm font-medium ${
              connected
                ? 'bg-green-500/10 text-green-400'
                : 'bg-slate-800 text-slate-400'
            }`}>

            <span className={`h-2 w-2 rounded-full ${
              connected
                ? 'animate-pulse bg-green-400'
                : 'bg-slate-500'
            }`} />

            {status}

          </span>

        </div>

        {/* Error notification */}

        {(wifiError || wifi?.error) && (

          <div className="mt-5 rounded-lg
            border border-yellow-500/20
            bg-yellow-500/10 p-3
            text-sm text-yellow-400">

            {wifi?.error ??
              'Unable to retrieve Wi-Fi data'}

          </div>

        )}

        {/* ======================================
            SIGNAL STRENGTH
        ======================================= */}

        <div className="mt-6">

          <div className="mb-2 flex items-center
            justify-between">

            <span className="text-sm text-slate-400">
              Signal Strength
            </span>

            <span className="text-2xl font-bold">
              {formatValue(signal, '%')}
            </span>

          </div>

          <div className="h-3 overflow-hidden
            rounded-full bg-slate-800">

            <div
              className={`h-full rounded-full
                transition-all duration-500 ${signalColor}`}
              style={{
                width: `${signal ?? 0}%`,
              }}
            />

          </div>

          <p className="mt-2 text-xs text-slate-500">

            {signal === null
              ? 'Signal unavailable'
              : signal >= 75
                ? 'Excellent signal quality'
                : signal >= 40
                  ? 'Moderate signal quality'
                  : 'Weak signal quality'}

          </p>

        </div>

      </div>

      {/* ======================================
          WI-FI METRIC CARDS
      ======================================= */}

      <div className="grid grid-cols-1 gap-4
        sm:grid-cols-2 lg:grid-cols-3">

        {metrics.map(({ name, value, icon: Icon }) => (

          <div
            key={name}
            className="rounded-xl border border-slate-800
              bg-slate-900 p-5 transition-colors
              hover:border-cyan-500/40"
          >

            <Icon className="mb-3 h-6 w-6 text-cyan-400" />

            <p className="text-sm text-slate-400">
              {name}
            </p>

            <h3 className="mt-2 break-words
              text-xl font-bold">

              {connected ? value : '--'}

            </h3>

          </div>

        ))}

      </div>

      {/* ======================================
          WIRELESS NETWORK DETAILS
      ======================================= */}

      <div className="rounded-xl border border-slate-800
        bg-slate-900 p-6">

        <div className="mb-5 flex items-center gap-3">

          <Wifi className="text-cyan-400" />

          <h3 className="text-xl font-semibold">
            Wireless Network Details
          </h3>

        </div>

        <div className="grid grid-cols-1 gap-5
          md:grid-cols-2">

          {wirelessDetails.map(([label, value]) => (

            <div key={label}>

              <p className="text-sm text-slate-400">
                {label}
              </p>

              <p className="mt-1 break-words
                font-medium text-slate-200">

                {connected
                  ? formatValue(value)
                  : '--'}

              </p>

            </div>

          ))}

        </div>

      </div>

      {/* ======================================
          NETWORK CONFIGURATION
      ======================================= */}

      <div className="rounded-xl border border-slate-800
        bg-slate-900 p-6">

        <div className="mb-5 flex items-center gap-3">

          <Network className="text-cyan-400" />

          <h3 className="text-xl font-semibold">
            Network Configuration
          </h3>

        </div>

        {(configError || config?.error) && (

          <div className="mb-5 rounded-lg
            border border-yellow-500/20
            bg-yellow-500/10 p-3
            text-sm text-yellow-400">

            {config?.error ??
              'Unable to retrieve network configuration'}

          </div>

        )}

        <div className="grid grid-cols-1 gap-5
          md:grid-cols-2 lg:grid-cols-3">

          {networkDetails.map(([label, value]) => (

            <div key={label}>

              <p className="text-sm text-slate-400">
                {label}
              </p>

              <p className="mt-1 break-words
                font-medium text-slate-200">

                {connected && config?.status === 'success'
                  ? formatValue(value)
                  : '--'}

              </p>

            </div>

          ))}

        </div>

        <p className="mt-5 border-t border-slate-800
          pt-4 text-xs text-slate-500">

          Configuration updated: {
            config?.timestamp
              ? new Date(
                  config.timestamp
                ).toLocaleTimeString()
              : '--'
          }

        </p>

      </div>

      {/* ======================================
          LAST UPDATE
      ======================================= */}

      <p className="text-right text-xs text-slate-500">

        Wi-Fi updated: {
          wifi?.timestamp
            ? new Date(
                wifi.timestamp
              ).toLocaleTimeString()
            : '--'
        }

      </p>

    </section>
  )
}

// IMPORTANT: Default component export
export default WifiPanel
