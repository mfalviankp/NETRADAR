import { memo, useState } from "react";

import {
    Activity,
    Clock,
    Globe,
    HeartPulse,
    Loader2,
    Network,
    Router,
    Route,
    ShieldCheck,
    Wrench,
    XCircle,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import type { WifiInfo } from "../../services/api";
import type { DiagnosticType } from "../../services/diagnosticsApi";

import { getNetworkConfiguration } from "../../services/api";
import { usePolling } from "../../hooks/usePolling";
import { useDiagnostic } from "../../hooks/useDiagnostic";

import {
    DiagnosticErrorNotice,
    DiagnosticNotice,
    DiagnosticStatus,
} from "./DiagnosticsShared";

import PingDiagnosticsPanel from "./PingDiagnosticsPanel";
import TraceroutePanel from "./TraceroutePanel";
import DNSDiagnosticsPanel from "./DNSDiagnosticsPanel";
import TCPDiagnosticsPanel from "./TCPDiagnosticsPanel";
import HealthAssessmentPanel from "./HealthAssessmentPanel";

interface DiagnosticsPanelProps {
    backendOnline: boolean;
    wifi: WifiInfo | null;
}

interface SessionProps {
    backendOnline: boolean;
    gateway: string | null;
}

interface DiagnosticTab {
    id: DiagnosticType;
    label: string;
    title: string;
    description: string;
    icon: LucideIcon;
    iconColor: string;
}

const diagnosticTabs: DiagnosticTab[] = [
    {
        id: "ping",
        label: "Ping",
        title: "Ping Diagnostics",
        description: "Measure latency, jitter and packet loss.",
        icon: Activity,
        iconColor: "text-cyan-400",
    },
    {
        id: "traceroute",
        label: "Traceroute",
        title: "Traceroute Analyzer",
        description: "Analyze responding network hops.",
        icon: Route,
        iconColor: "text-violet-400",
    },
    {
        id: "dns",
        label: "DNS",
        title: "DNS Diagnostics",
        description: "Inspect domain resolution and DNS records.",
        icon: Globe,
        iconColor: "text-blue-400",
    },
    {
        id: "tcp",
        label: "TCP",
        title: "TCP Connectivity",
        description: "Test an authorized transport endpoint.",
        icon: Network,
        iconColor: "text-amber-400",
    },
    {
        id: "health_assessment",
        label: "Health",
        title: "Network Health Assessment",
        description: "Correlate connectivity checks and findings.",
        icon: HeartPulse,
        iconColor: "text-emerald-400",
    },
];

function DiagnosticsSession({
    backendOnline,
    gateway,
}: SessionProps) {

    const [activeTab, setActiveTab] =
        useState<DiagnosticType>("ping");

    const [permissionConfirmed, setPermissionConfirmed] =
        useState(false);

    const execution = useDiagnostic();

    const authorized =
        backendOnline && permissionConfirmed;

    const currentTab =
        diagnosticTabs.find((tab) => tab.id === activeTab)
        ?? diagnosticTabs[0];

    const ActiveIcon = currentTab.icon;

    function handleTabChange(tab: DiagnosticType) {
        if (execution.running || tab === activeTab) return;

        execution.reset();
        setPermissionConfirmed(false);
        setActiveTab(tab);
    }

    function renderModule() {

        const props = {
            execution,
            authorized,
            backendOnline,
            gateway,
        };

        switch (activeTab) {
            case "ping":
                return <PingDiagnosticsPanel {...props}/>;

            case "traceroute":
                return <TraceroutePanel {...props}/>;

            case "dns":
                return <DNSDiagnosticsPanel {...props}/>;

            case "tcp":
                return <TCPDiagnosticsPanel {...props}/>;

            case "health_assessment":
                return <HealthAssessmentPanel {...props}/>;
        }
    }

    const moduleStatus =
        execution.running
            ? "warning"
            : execution.result?.type === "health_assessment"
                ? execution.result.health_status
                : execution.result
                    ? execution.result.status
                    : execution.error
                        ? "failed"
                        : "unavailable";

    const moduleStatusLabel =
        execution.running
            ? "Running"
            : execution.result
                ? undefined
                : execution.error
                    ? "Request Error"
                    : "Idle";

    return (
        <section
            aria-label="Network Diagnostics"
            className="min-w-0 space-y-6"
        >

            {/* HEADER */}

            <header className="rounded-2xl border border-slate-800 bg-[#101827] p-5 sm:p-6">

                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

                    <div className="flex items-start gap-4">

                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                            <Wrench size={24}/>
                        </div>

                        <div className="min-w-0">

                            <h2 className="text-xl font-bold text-white sm:text-2xl">
                                Network Diagnostics
                            </h2>

                            <p className="mt-1 text-sm text-slate-400">
                                Analyze, troubleshoot and understand your network.
                            </p>

                        </div>

                    </div>

                    <div className="flex flex-wrap items-center gap-2">

                        <DiagnosticStatus
                            status={backendOnline ? "success" : "unavailable"}
                            label={backendOnline ? "Backend Online" : "Backend Offline"}
                        />

                        <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-400">

                            <Router size={14}/>

                            Gateway:

                            <span className="text-slate-200">
                                {gateway ?? "Unavailable"}
                            </span>

                        </span>

                    </div>

                </div>

                <div className="mt-5 flex flex-wrap gap-4 border-t border-slate-800 pt-4 text-xs text-slate-500">

                    <span className="flex items-center gap-2">
                        <Clock size={14}/> On-demand diagnostics
                    </span>

                    <span className="flex items-center gap-2">
                        <ShieldCheck size={14}/> Authorized targets
                    </span>

                    <span className="flex items-center gap-2">
                        <Activity size={14}/> Single active operation
                    </span>

                </div>

            </header>

            {!backendOnline && (
                <DiagnosticNotice
                    title="Diagnostics Backend Offline"
                    tone="warning"
                >
                    Start the local backend before running diagnostics.
                </DiagnosticNotice>
            )}

            {/* AUTHORIZATION GUARD */}

            <div className={`rounded-2xl border p-5 ${
                authorized
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-slate-800 bg-[#101827]"
            }`}>

                <div className="flex items-start gap-3">

                    <ShieldCheck
                        size={23}
                        className={`shrink-0 ${
                            authorized
                                ? "text-emerald-400"
                                : "text-cyan-400"
                        }`}
                    />

                    <div className="min-w-0 flex-1">

                        <h3 className="text-sm font-semibold text-slate-200">
                            Authorized Diagnostics
                        </h3>

                        <p className="mt-2 text-xs leading-relaxed text-slate-400">
                            Diagnostic operations generate active network
                            requests. Only test authorized systems.
                            Permission is reset when switching modules
                            or when a network session change is detected.
                        </p>

                        <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-700 bg-[#080e19] p-3">

                            <input
                                type="checkbox"
                                checked={authorized}
                                disabled={!backendOnline || execution.running}
                                onChange={(event) => {
                                    if (!backendOnline || execution.running) return;
                                    setPermissionConfirmed(event.target.checked);
                                }}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
                            />

                            <span className="text-xs leading-relaxed text-slate-300">
                                I confirm that I have permission to perform
                                the selected diagnostic operation on the
                                permitted destinations.
                            </span>

                        </label>

                        {authorized && (
                            <p className="mt-3 text-xs text-emerald-400">
                                Authorization confirmed for the selected module.
                            </p>
                        )}

                    </div>

                </div>

            </div>

            {/* MODULE NAVIGATION */}

            <nav
                aria-label="Diagnostic modules"
                className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5"
            >

                {diagnosticTabs.map((tab) => {

                    const Icon = tab.icon;
                    const selected = activeTab === tab.id;

                    return (
                        <button
                            key={tab.id}
                            type="button"
                            aria-pressed={selected}
                            disabled={execution.running}
                            onClick={() => handleTabChange(tab.id)}
                            className={`
                                flex min-w-0 items-center gap-3
                                rounded-xl border p-3 text-left
                                transition-colors
                                focus-visible:outline-none
                                focus-visible:ring-2
                                focus-visible:ring-cyan-400
                                disabled:cursor-not-allowed
                                disabled:opacity-60
                                ${selected
                                    ? "border-cyan-500/40 bg-cyan-500/10"
                                    : "border-slate-800 bg-[#101827] hover:border-slate-600"}
                            `}
                        >

                            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 ${tab.iconColor}`}>
                                <Icon size={19}/>
                            </div>

                            <div className="min-w-0">
                                <p className={`text-sm font-semibold ${
                                    selected ? "text-cyan-300" : "text-slate-300"
                                }`}>
                                    {tab.label}
                                </p>
                                <p className="mt-1 text-[10px] text-slate-500">
                                    {selected ? "Selected" : "Diagnostic"}
                                </p>
                            </div>

                        </button>
                    );
                })}

            </nav>

            {/* ACTIVE MODULE */}

            <div
                aria-busy={execution.running}
                className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-[#101827] p-5 sm:p-6"
            >

                <div className="flex flex-wrap items-center justify-between gap-3">

                    <div className="flex min-w-0 items-center gap-3">

                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 ${currentTab.iconColor}`}>
                            <ActiveIcon size={23}/>
                        </div>

                        <div className="min-w-0">

                            <h3 className="text-lg font-semibold text-slate-100">
                                {currentTab.title}
                            </h3>

                            <p className="mt-1 text-xs text-slate-400">
                                {currentTab.description}
                            </p>

                        </div>

                    </div>

                    <DiagnosticStatus
                        status={moduleStatus}
                        label={moduleStatusLabel}
                    />

                </div>

                <div className="my-5 border-t border-slate-800"/>

                {execution.running && (
                    <div
                        role="status"
                        className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4"
                    >

                        <div className="flex items-center gap-3">

                            <Loader2
                                size={22}
                                className="animate-spin text-cyan-400"
                            />

                            <div>
                                <p className="text-sm font-medium text-cyan-300">
                                    Running diagnostics...
                                </p>
                                <p className="mt-1 text-xs text-slate-400">
                                    Waiting for backend results.
                                </p>
                            </div>

                        </div>

                        <button
                            type="button"
                            onClick={execution.cancel}
                            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 hover:text-red-400"
                        >
                            <XCircle size={15}/>
                            Stop Waiting
                        </button>

                    </div>
                )}

                {execution.error && (
                    <div className="mb-5">
                        <DiagnosticErrorNotice error={execution.error}/>
                    </div>
                )}

                {renderModule()}

            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#080e19] p-4 text-xs text-slate-500">

                <span className="flex items-center gap-2">
                    <ShieldCheck size={16} className="text-cyan-500"/>
                    Local Access · Authorized Targets
                </span>

                <span>NETRADAR Diagnostic Engine</span>

            </footer>

        </section>
    );
}

// Fetch fresh configuration after observed Wi-Fi changes.

function ConnectedDiagnostics({
    wifi,
}: {
    wifi: WifiInfo;
}) {

    const configuration = usePolling(
        getNetworkConfiguration,
        20000,
        { pauseWhenHidden: true },
    );

    const config =
        configuration.error || configuration.loading
            ? null
            : configuration.data;

    const gateway =
        config?.status === "success"
        && config.interface === wifi.interface
        && Array.isArray(config.gateway)
            ? config.gateway[0] ?? null
            : null;

    return (
        <DiagnosticsSession
            key={gateway ?? "gateway-unavailable"}
            backendOnline={true}
            gateway={gateway}
        />
    );
}

// Remount the session whenever the observed
// backend or Wi-Fi identity changes.

function DiagnosticsPanel({
    backendOnline,
    wifi,
}: DiagnosticsPanelProps) {

    const identity = JSON.stringify([
        backendOnline,
        wifi?.connected ?? null,
        wifi?.interface ?? null,
        wifi?.ssid ?? null,
        wifi?.bssid ?? null,
    ]);

    if (
        !backendOnline
        || !wifi
        || wifi.connected !== true
    ) {
        return (
            <DiagnosticsSession
                key={identity}
                backendOnline={backendOnline}
                gateway={null}
            />
        );
    }

    return (
        <ConnectedDiagnostics
            key={identity}
            wifi={wifi}
        />
    );
}

export default memo(DiagnosticsPanel);
