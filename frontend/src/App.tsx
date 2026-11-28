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

function App() {
  const [system, setSystem] = useState<SystemInfo | null>(null)
  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([])
  const [connected, setConnected] = useState(false)
  const [lastUpdate, setLastUpdate] = useState('--')
  const [error, setError] = useState(false)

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

  const activeInterfaces = interfaces.filter(
    (item) => item.is_up === true
  )

  const metrics = [
    {
      name: 'Backend Status',
      value: connected ? 'Online' : 'Offline',
      icon: Server,
    },
    {
      name: 'CPU Usage',
      value: system ? `${system.cpu_usage}%` : '--',
      icon: Cpu,
    },
    {
      name: 'Memory Usage',
      value: system ? `${system.memory_usage}%` : '--',
      icon: MemoryStick,
    },
    {
      name: 'Active Interfaces',
      value: activeInterfaces.length,
      icon: Network,
    },
  ]

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-200">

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

        <div className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-full ${
            connected ? 'bg-green-400' : 'bg-red-400'
          }`} />

          <span className="text-sm">
            {connected ? 'Backend Online' : 'Backend Offline'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-8">

        <h2 className="text-3xl font-bold">
          Network Overview
        </h2>

        <p className="mt-2 text-sm text-slate-400">
          Last updated: {lastUpdate}
        </p>

        {error && (
          <div className="mt-5 rounded-xl border
            border-red-500/30 bg-red-500/10
            p-4 text-red-400">
            Backend unavailable. Displayed metrics may be outdated.
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-5
          sm:grid-cols-2 lg:grid-cols-4">

          {metrics.map(({ name, value, icon: Icon }) => (
            <div key={name}
              className="rounded-xl border border-slate-800
              bg-slate-900 p-6">

              <Icon className="mb-4 h-7 w-7 text-cyan-400" />

              <p className="text-sm text-slate-400">
                {name}
              </p>

              <h3 className="mt-2 text-2xl font-bold">
                {value}
              </h3>
            </div>
          ))}
        </div>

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
                <p className="mt-1 font-medium">
                  {value ?? '--'}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-xl border
          border-slate-800 bg-slate-900 p-6">

          <h3 className="text-xl font-semibold">
            Network Interfaces
          </h3>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">

              <thead className="text-slate-400">
                <tr className="border-b border-slate-700">
                  <th className="p-3">Interface</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">IPv4</th>
                  <th className="p-3">Link Speed</th>
                  <th className="p-3">MTU</th>
                </tr>
              </thead>

              <tbody>
                {interfaces.map((item) => (
                  <tr key={item.interface}
                    className="border-b border-slate-800">

                    <td className="p-3 font-medium">
                      {item.interface}
                    </td>

                    <td className={`p-3 ${
                      item.is_up
                        ? 'text-green-400'
                        : 'text-slate-500'
                    }`}>
                      {item.is_up === null
                        ? 'Unknown'
                        : item.is_up ? 'UP' : 'DOWN'}
                    </td>

                    <td className="p-3">
                      {item.addresses
                        .filter(a => a.family === 'AF_INET')
                        .map(a => a.address)
                        .join(', ') || '--'}
                    </td>

                    <td className="p-3">
                      {item.speed_mbps && item.speed_mbps > 0
                        ? `${item.speed_mbps} Mbps`
                        : '--'}
                    </td>

                    <td className="p-3">
                      {item.mtu ?? '--'}
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        </section>

      </main>
    </div>
  )
}

export default App
