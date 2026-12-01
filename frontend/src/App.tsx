import { useState, useEffect } from 'react'
import {
  Radar,
  Cpu,
  MemoryStick,
  Server,
  Network,
  Monitor,
} from 'lucide-react'

import {
  getHealth,
  getSystemInfo,
  getNetworkInterfaces,
} from './services/api'

import type {
  SystemInfo,
  NetworkInterface,
} from './services/api'

import WifiPanel from './components/WifiPanel'
import TrafficPanel from './components/TrafficPanel'

function App() {
  const [system, setSystem] = useState<SystemInfo | null>(null)

  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([])

  const [connected, setConnected] = useState(false)

  const [lastUpdate, setLastUpdate] = useState('--')

  const [error, setError] = useState(false)

  // Mengambil data aktual dari backend
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>

    const fetchData = async () => {
      try {
        const [health, systemData, networkData] =
          await Promise.all([
            getHealth(),
            getSystemInfo(),
            getNetworkInterfaces(),
          ])

        if (!active) return

        setConnected(health.status === 'healthy')
        setSystem(systemData)
        setInterfaces(networkData)
        setLastUpdate(new Date().toLocaleTimeString())
        setError(false)

      } catch {
        if (!active) return

        setConnected(false)
        setError(true)

      } finally {
        if (active) {
          timer = setTimeout(fetchData, 3000)
        }
      }
    }

    fetchData()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  // Memfilter interface yang aktif
  const activeInterfaces = interfaces.filter(
    (item) => item.is_up === true
  )

  // Data kartu monitoring
  const metrics = [
    {
      name: 'Backend Status',
      value: connected ? 'Online' : 'Offline',
      icon: Server,
      color: connected ? 'text-green-400' : 'text-red-400',
    },
    {
      name: 'CPU Usage',
      value: system ? `${system.cpu_usage}%` : '--',
      icon: Cpu,
      color:
        system && system.cpu_usage >= 85
          ? 'text-red-400'
          : 'text-slate-100',
    },
    {
      name: 'Memory Usage',
      value: system ? `${system.memory_usage}%` : '--',
      icon: MemoryStick,
      color:
        system && system.memory_usage >= 85
          ? 'text-yellow-400'
          : 'text-slate-100',
    },
    {
      name: 'Active Interfaces',
      value: system ? activeInterfaces.length : '--',
      icon: Network,
      color: 'text-slate-100',
    },
  ]

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-200">

      {/* ================= HEADER ================= */}

      <header className="flex flex-wrap items-center
        justify-between gap-4 border-b
        border-slate-800 px-8 py-5">

        <div className="flex items-center gap-3">

          <Radar className="h-10 w-10 text-cyan-400" />

          <div>

            <h1 className="text-2xl font-bold tracking-widest">
              NETRADAR
            </h1>

            <p className="text-xs text-slate-400">
              Network Intelligence Dashboard
            </p>

          </div>

        </div>

        {/* Backend Connection Status */}

        <div className="flex items-center gap-2">

          <span className={`h-3 w-3 rounded-full ${
            connected
              ? 'animate-pulse bg-green-400'
              : 'bg-red-400'
          }`} />

          <span className="text-sm">
            {connected
              ? 'Backend Online'
              : 'Backend Offline'}
          </span>

        </div>

      </header>

      {/* ================= MAIN CONTENT ================= */}

      <main className="mx-auto max-w-7xl p-4 md:p-8">

        {/* Dashboard Title */}

        <h2 className="text-3xl font-bold">
          Network Overview
        </h2>

        <p className="mt-2 text-sm text-slate-400">
          Real-time Wi-Fi intelligence and network monitoring
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Last updated: {lastUpdate}
        </p>

        {/* Error Notification */}

        {error && (
          <div className="mt-5 rounded-xl
            border border-red-500/30
            bg-red-500/10 p-4 text-red-400">

            Backend unavailable.
            Displayed system metrics may be outdated.

          </div>
        )}

        {/* ================= METRIC CARDS ================= */}

        <div className="mt-8 grid grid-cols-1 gap-5
          sm:grid-cols-2 lg:grid-cols-4">

          {metrics.map(({ name, value, icon: Icon, color }) => (

            <div
              key={name}
              className="rounded-xl border border-slate-800
                bg-slate-900 p-6 transition-colors
                hover:border-cyan-500/40"
            >

              <Icon className="mb-4 h-7 w-7 text-cyan-400" />

              <p className="text-sm text-slate-400">
                {name}
              </p>

              <h3 className={`mt-2 text-2xl font-bold ${color}`}>
                {value}
              </h3>

            </div>

          ))}

        </div>

        {/* ================= WI-FI INTELLIGENCE ================= */}

        <WifiPanel />

        <TrafficPanel />

        {/* ================= SYSTEM INFORMATION ================= */}

        <section className="mt-8 rounded-xl border
          border-slate-800 bg-slate-900 p-6">

          <div className="flex items-center gap-3">

            <Monitor className="text-cyan-400" />

            <h3 className="text-xl font-semibold">
              System Information
            </h3>

          </div>

          <div className="mt-5 grid grid-cols-1 gap-5
            md:grid-cols-2">

            {[
              ['Hostname', system?.hostname],
              ['Operating System', system?.operating_system],
              ['OS Version', system?.os_version],
              ['Architecture', system?.architecture],
            ].map(([label, value]) => (

              <div key={label}>

                <p className="text-sm text-slate-400">
                  {label}
                </p>

                <p className="mt-1 break-words font-medium">
                  {value ?? '--'}
                </p>

              </div>

            ))}

          </div>

        </section>

        {/* ================= NETWORK INTERFACES ================= */}

        <section className="mt-8 rounded-xl border
          border-slate-800 bg-slate-900 p-6">

          <div className="flex flex-wrap items-center
            justify-between gap-3">

            <div className="flex items-center gap-3">

              <Network className="text-cyan-400" />

              <h3 className="text-xl font-semibold">
                Network Interfaces
              </h3>

            </div>

            <span className="rounded-full bg-cyan-500/10
              px-3 py-1 text-xs text-cyan-400">

              {interfaces.length} Interfaces Detected

            </span>

          </div>

          <div className="mt-5 overflow-x-auto">

            <table className="w-full text-left text-sm">

              {/* Table Header */}

              <thead className="text-slate-400">

                <tr className="border-b border-slate-700">

                  <th className="p-3">Interface</th>

                  <th className="p-3">Status</th>

                  <th className="p-3">IPv4 Address</th>

                  <th className="p-3">Link Speed</th>

                  <th className="p-3">MTU</th>

                </tr>

              </thead>

              {/* Table Body */}

              <tbody>

                {interfaces.map((item) => (

                  <tr
                    key={item.interface}
                    className="border-b border-slate-800
                      transition-colors hover:bg-slate-800/40"
                  >

                    <td className="p-3 font-medium">
                      {item.interface}
                    </td>

                    {/* Interface Status */}

                    <td className="p-3">

                      <span className={`inline-flex items-center
                        gap-2 rounded-full px-3 py-1 text-xs ${
                          item.is_up
                            ? 'bg-green-500/10 text-green-400'
                            : 'bg-slate-800 text-slate-400'
                        }`}>

                        <span className={`h-2 w-2 rounded-full ${
                          item.is_up
                            ? 'bg-green-400'
                            : 'bg-slate-500'
                        }`} />

                        {item.is_up === null
                          ? 'Unknown'
                          : item.is_up
                            ? 'UP'
                            : 'DOWN'}

                      </span>

                    </td>

                    {/* IPv4 Address */}

                    <td className="p-3">

                      {item.addresses
                        .filter(a => a.family === 'AF_INET')
                        .map(a => a.address)
                        .join(', ') || '--'}

                    </td>

                    {/* Link Speed */}

                    <td className="p-3">

                      {item.speed_mbps && item.speed_mbps > 0
                        ? `${item.speed_mbps} Mbps`
                        : '--'}

                    </td>

                    {/* MTU */}

                    <td className="p-3">
                      {item.mtu ?? '--'}
                    </td>

                  </tr>

                ))}

                {interfaces.length === 0 && (

                  <tr>

                    <td
                      colSpan={5}
                      className="p-6 text-center text-slate-500"
                    >
                      No network interfaces detected
                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

        </section>

        {/* ================= FOOTER ================= */}

        <footer className="mt-10 border-t
          border-slate-800 py-6 text-center">

          <p className="text-sm font-semibold tracking-widest
            text-cyan-400">

            NETRADAR

          </p>

          <p className="mt-2 text-xs text-slate-500">

            Know Your Network. Detect Anomalies. Stay Connected.

          </p>

          <p className="mt-2 text-xs text-slate-600">

            Real-Time Network Intelligence & Observability

          </p>

          <p className="mt-3 text-xs text-slate-600">

            Version 0.1.0 — Under Development

          </p>

        </footer>

      </main>

    </div>
  )
}

export default App
