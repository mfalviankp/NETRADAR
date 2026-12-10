import {
  lazy,
  memo,
  useEffect,
  useState,
} from "react";

import {
  Activity,
  Clock,
  AlertTriangle,
} from "lucide-react";

import {
  getHealth,
  getSystemInfo,
  getNetworkInterfaces,
  getWifiInfo,
} from "./services/api";

import type {
  SystemInfo,
  NetworkInterface,
} from "./services/api";

// ==========================================
// DASHBOARD LAYOUT
// ==========================================

import DashboardLayout from "./layouts/DashboardLayout";

import DeferredSection from "./components/DeferredSection";

// ==========================================
// EAGER COMPONENTS
// ==========================================

import OverviewPanel from "./components/OverviewPanel";

import WifiPanel from "./components/WifiPanel";

import TrafficPanel from "./components/TrafficPanel";

import AnomalyPanel from "./components/AnomalyPanel";
import SettingsProvider from "./context/SettingsProvider";

// ==========================================
// CUSTOM HOOKS
// ==========================================

import { useTelemetry } from "./hooks/useTelemetry";

import { usePolling } from "./hooks/usePolling";

// ==========================================
// LAZY COMPONENTS
// ==========================================

const WifiAnalyzerPanel = memo(
  lazy(() =>
    import("./components/WifiAnalyzerPanel")
  ),
);

const NetworkDiscoveryGuard = lazy(() =>
  import("./components/NetworkDiscoveryGuard")
);

const DiagnosticsPanel = lazy(() =>
  import("./components/diagnostics/DiagnosticsPanel")
);

const HistoryPanel = memo(
  lazy(() =>
    import("./components/HistoryPanel")
  ),
);

const SystemPanel = lazy(() =>
  import("./components/SystemPanel")
);

const SettingsPanel = memo(
  lazy(() =>
    import("./components/SettingsPanel")
  ),
);

// ==========================================
// APPLICATION CONFIGURATION
// ==========================================

const APP_VERSION = "1.0.0";

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {

  // ========================================
  // SHARED WEBSOCKET CONNECTION
  // ========================================

  const stream = useTelemetry();

  // ========================================
  // SHARED WIFI POLLING
  // ========================================

  const wifiResult = usePolling(
    getWifiInfo,
    5000,
  );

  // ========================================
  // SYSTEM STATE
  // ========================================

  const [system, setSystem] =
    useState<SystemInfo | null>(null);

  const [interfaces, setInterfaces] =
    useState<NetworkInterface[]>([]);

  const [connected, setConnected] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState(false);

  const [lastUpdate, setLastUpdate] =
    useState("--");

  // ========================================
  // SYSTEM MONITORING
  // ========================================

  useEffect(() => {

    let active = true;

    let timer:
      ReturnType<typeof setTimeout> | undefined;

    async function fetchData() {

      try {

        const [
          health,
          systemData,
          networkData,
        ] = await Promise.all([

          getHealth(),

          getSystemInfo(),

          getNetworkInterfaces(),

        ]);

        if (!active) return;

        const healthy =
          health.status === "healthy";

        setConnected(healthy);

        setSystem(systemData);

        setInterfaces(networkData);

        setLastUpdate(
          new Date().toLocaleTimeString("id-ID"),
        );

        setError(!healthy);

      } catch {

        if (!active) return;

        setConnected(false);

        setError(true);

      } finally {

        if (active) {

          setLoading(false);

          timer = setTimeout(
            fetchData,
            3000,
          );

        }
      }
    }

    void fetchData();

    return () => {

      active = false;

      clearTimeout(timer);

    };

  }, []);

  // ========================================
  // VALID WIFI INFORMATION
  // ========================================

  const wifi = wifiResult.error
    ? null
    : wifiResult.data;

  // ========================================
  // DASHBOARD
  // ========================================

  return (
    <SettingsProvider>
    <DashboardLayout>

      <main className="min-w-0 w-full space-y-8">

        {/* ==================================
            NETWORK OVERVIEW
        ================================== */}

        <section
          id="overview"
          className="min-w-0 scroll-mt-32 space-y-6"
        >

          {/* DASHBOARD HEADER */}

          <header className="rounded-2xl border border-slate-800 bg-[var(--app-surface)] p-5 sm:p-6">

            <div className="flex flex-wrap items-center justify-between gap-5">

              <div>

                <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-cyan-400">

                  <Activity className="h-4 w-4" />

                  Network Observability

                </div>

                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">

                  Network Overview

                </h1>

                <p className="mt-2 text-sm text-slate-400">

                  Real-time visibility into your network,
                  wireless connection, and system performance.

                </p>

              </div>

              {/* BACKEND CONNECTION STATUS */}

              <div
                role="status"
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium ${
                  loading

                    ? "border-amber-500/20 bg-amber-500/10 text-amber-400"

                    : connected

                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"

                      : "border-red-500/20 bg-red-500/10 text-red-400"
                }`}
              >

                <span className="h-2 w-2 rounded-full bg-current" />

                {loading

                  ? "Connecting..."

                  : connected

                    ? "Backend Online"

                    : "Backend Offline"}

              </div>

            </div>

            {/* LAST SYSTEM UPDATE */}

            <div className="mt-5 flex items-center gap-2 border-t border-slate-800 pt-4 text-xs text-slate-500">

              <Clock className="h-4 w-4" />

              Last system update: {lastUpdate}

            </div>

          </header>

          {/* BACKEND ERROR NOTIFICATION */}

          {error && (

            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4"
            >

              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />

              <div>

                <p className="font-medium text-red-400">

                  Backend connection unavailable

                </p>

                <p className="mt-1 text-sm text-red-300/80">

                  Some network information may be unavailable
                  or outdated. NETRADAR will retry automatically.

                </p>

              </div>

            </div>

          )}

          {/* OVERVIEW PANEL */}

          <OverviewPanel
            stream={stream}
            system={system}
            backendOnline={connected}
            wifi={wifi}
          />

        </section>

        {/* ==================================
            WI-FI INTELLIGENCE
        ================================== */}

        <section
          id="wifi"
          className="min-w-0 scroll-mt-32"
        >

          <WifiPanel
            wifiResult={wifiResult}
          />

        </section>

        {/* ==================================
            REAL-TIME TRAFFIC MONITORING
        ================================== */}

        <section
          id="traffic"
          className="min-w-0 scroll-mt-32"
        >

          <TrafficPanel
            stream={stream}
          />

        </section>

        {/* ==================================
            WI-FI ANALYZER
            DEFERRED LOADING
        ================================== */}

        <DeferredSection
          id="wifi-analyzer"
          title="Wi-Fi Analyzer"
        >

          <WifiAnalyzerPanel />

        </DeferredSection>

        {/* ==================================
            NETWORK DEVICES
            DEFERRED LOADING
        ================================== */}

        <DeferredSection
          id="devices"
          title="Network Devices"
        >

          <NetworkDiscoveryGuard
            wifiResult={wifiResult}
          />

        </DeferredSection>

        {/* ==================================
            NETWORK DIAGNOSTICS
            DEFERRED LOADING
        ================================== */}

        <DeferredSection
          id="diagnostics"
          title="Network Diagnostics"
        >

          <DiagnosticsPanel
            backendOnline={connected}
            wifi={wifi}
          />

        </DeferredSection>

        {/* ==================================
            ANOMALY DETECTION & ALERTS

            Remains mounted to preserve
            real-time alert notifications.
        ================================== */}

        <section
          id="anomalies"
          className="min-w-0 scroll-mt-36 lg:scroll-mt-6"
        >

          <AnomalyPanel />

        </section>

        {/* ==================================
            HISTORY & REPORTS
            DEFERRED LOADING
        ================================== */}

        <DeferredSection
          id="history"
          title="History & Reports"
        >

          <HistoryPanel />

        </DeferredSection>

        {/* ==================================
            SYSTEM AND INTERFACES
            DEFERRED LOADING
        ================================== */}

        <DeferredSection
          id="system"
          title="System & Interfaces"
          className="lg:scroll-mt-32"
        >

          <SystemPanel
            system={system}
            interfaces={interfaces}
            backendOnline={connected}
            loading={loading}
          />

        </DeferredSection>

        {/* ==================================
            APPLICATION SETTINGS
            DEFERRED LOADING
        ================================== */}

        <DeferredSection
          id="settings"
          title="Application Settings"
        >

          <SettingsPanel />

        </DeferredSection>

        {/* ==================================
            FOOTER
        ================================== */}

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 py-6">

          <div>

            <p className="text-sm font-bold tracking-widest text-cyan-400">

              NETRADAR

            </p>

            <p className="mt-2 text-xs text-slate-500">

              Know Your Network. Detect Anomalies.
              Stay Connected.

            </p>

          </div>

          <div className="text-xs text-slate-500 sm:text-right">

            <p>

              Real-Time Network Intelligence &amp; Observability

            </p>

            <p className="mt-2 text-slate-600">

              Version {APP_VERSION}

            </p>

          </div>

        </footer>

      </main>

    </DashboardLayout>
    </SettingsProvider>
  );

}

export default App;
