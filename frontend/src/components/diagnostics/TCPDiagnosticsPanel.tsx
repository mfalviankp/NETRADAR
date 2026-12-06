import { useState } from "react";

import {
    Activity,
    Clock,
    Laptop,
    Network,
    Server,
    ArrowRightLeft,
    Info,
} from "lucide-react";

import {
    TCP_TARGET_PRESETS,
    runTCPDiagnostics,
} from "../../services/diagnosticsApi";

import {
    DiagnosticEmptyState,
    DiagnosticField,
    DiagnosticMetric,
    DiagnosticNotice,
    DiagnosticRunButton,
    DiagnosticStatus,
    diagnosticInputClass,
    formatDiagnosticNumber,
    formatDiagnosticTimestamp,
} from "./DiagnosticsShared";

import type {
    DiagnosticPanelProps,
} from "./DiagnosticsShared";

const TIMEOUTS = [100, 500, 1000, 2000, 3000, 5000];

export default function TCPDiagnosticsPanel({
    execution,
    authorized,
    backendOnline,
}: DiagnosticPanelProps) {

    const [selected, setSelected] = useState(0);
    const [timeoutMs, setTimeoutMs] = useState(2000);

    const endpoint =
        TCP_TARGET_PRESETS[selected] ?? TCP_TARGET_PRESETS[0];

    const disabled = execution.running || !backendOnline;

    const canRun =
        authorized
        && backendOnline
        && !execution.running
        && TIMEOUTS.includes(timeoutMs);

    const result =
        execution.result?.type === "tcp"
            ? execution.result
            : null;

    function handleRun() {
        if (!canRun) return;

        void execution.run((signal) =>
            runTCPDiagnostics(
                {
                    authorized,
                    target: endpoint.target,
                    port: endpoint.port,
                    timeout_ms: timeoutMs,
                },
                signal,
            ),
        );
    }

    const connectionLabel =
        result?.connected === true
            ? "Connected"
            : result?.connected === false
                ? "Not Connected"
                : "Unknown";

    const connectionTone =
        result?.connected === true
            ? "green"
            : result?.connected === false
                ? "amber"
                : "slate";

    return (
        <div className="min-w-0 space-y-6">

            {/* CONFIGURATION */}

            <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

                <div className="flex items-center gap-2">
                    <Network size={18} className="text-amber-400"/>
                    <h4 className="text-sm font-semibold text-slate-200">
                        Connection Configuration
                    </h4>
                </div>

                <div className="mt-5 space-y-4">

                    <DiagnosticField
                        label="Destination Service"
                        htmlFor="tcp-target"
                        description="Select an endpoint permitted by the backend policy."
                    >
                        <select
                            id="tcp-target"
                            value={selected}
                            disabled={disabled}
                            className={diagnosticInputClass}
                            onChange={(event) => {
                                execution.reset();
                                setSelected(Number(event.target.value));
                            }}
                        >
                            {TCP_TARGET_PRESETS.map((item, index) => (
                                <option key={index} value={index}>
                                    {item.label} — {item.target}:{item.port}
                                </option>
                            ))}
                        </select>
                    </DiagnosticField>

                    <div className="grid grid-cols-2 gap-3">

                        <DiagnosticMetric
                            label="Destination IPv4"
                            value={endpoint.target}
                            tone="cyan"
                        />

                        <DiagnosticMetric
                            label="Destination Port"
                            value={String(endpoint.port)}
                            tone="purple"
                        />

                    </div>

                    <p className="text-xs text-slate-500">
                        {endpoint.description}
                    </p>

                    <DiagnosticField
                        label="Connection Timeout"
                        htmlFor="tcp-timeout"
                    >
                        <select
                            id="tcp-timeout"
                            value={timeoutMs}
                            disabled={disabled}
                            className={diagnosticInputClass}
                            onChange={(event) => {
                                execution.reset();
                                setTimeoutMs(Number(event.target.value));
                            }}
                        >
                            {TIMEOUTS.map((value) => (
                                <option key={value} value={value}>
                                    {value} ms
                                </option>
                            ))}
                        </select>
                    </DiagnosticField>

                    <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">

                        <p className="text-xs text-slate-500">
                            TCP · IPv4 · Single connection attempt
                        </p>

                        <DiagnosticRunButton
                            label="Run TCP Connectivity Test"
                            running={execution.running}
                            disabled={!canRun}
                            onRun={handleRun}
                        />

                    </div>

                    {!authorized && backendOnline && (
                        <p className="text-xs text-amber-400">
                            Confirm authorization above to enable the test.
                        </p>
                    )}

                </div>
            </div>

            {/* EMPTY STATE */}

            {!result && !execution.running && !execution.error && (
                <DiagnosticEmptyState
                    title="No TCP Results"
                    description="Select an authorized endpoint and run a connectivity test."
                />
            )}

            {/* RESULTS */}

            {result && (
                <div className="space-y-5">

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex flex-wrap items-center justify-between gap-3">

                            <div>
                                <p className="text-xs text-slate-500">
                                    Destination
                                </p>

                                <p className="mt-1 break-all font-mono text-lg text-slate-200">
                                    {result.target}:{result.port}
                                </p>
                            </div>

                            <DiagnosticStatus status={result.status}/>

                        </div>

                        <p className="mt-3 text-sm text-slate-400">
                            {result.message}
                        </p>

                        {result.error && (
                            <p className="mt-2 break-words text-xs text-red-400">
                                {result.error}
                            </p>
                        )}

                        {result.error_code !== null && (
                            <p className="mt-2 text-xs text-slate-500">
                                Socket error code: {result.error_code}
                            </p>
                        )}

                    </div>

                    {/* METRICS */}

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">

                        <DiagnosticMetric
                            label="Connection Status"
                            value={connectionLabel}
                            tone={connectionTone}
                        />

                        <DiagnosticMetric
                            label="Connection Time"
                            value={formatDiagnosticNumber(
                                result.connection_time_ms, 2, "ms",
                            )}
                            icon={<Activity size={16}/>}
                        />

                        <DiagnosticMetric
                            label="Destination Port"
                            value={String(result.port)}
                            tone="purple"
                        />

                        <DiagnosticMetric
                            label="Attempt Duration"
                            value={formatDiagnosticNumber(
                                result.attempt_duration_ms, 2, "ms",
                            )}
                            tone="amber"
                        />

                        <DiagnosticMetric
                            label="Protocol"
                            value="TCP"
                            tone="blue"
                        />

                        <DiagnosticMetric
                            label="Total Duration"
                            value={formatDiagnosticNumber(
                                result.duration_ms, 2, "ms",
                            )}
                            icon={<Clock size={16}/>}
                        />

                    </div>

                    {/* ENDPOINT VISUALIZATION */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

                        <h4 className="text-sm font-semibold text-slate-200">
                            Connection Visualization
                        </h4>

                        <div className="mt-5 grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">

                            <div className="min-w-0 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">

                                <Laptop size={25} className="text-cyan-400"/>

                                <p className="mt-3 text-xs text-slate-400">
                                    Local Endpoint
                                </p>

                                <p className="mt-1 break-all font-mono text-lg text-cyan-300">
                                    {result.local_endpoint.ip_address ?? "--"}
                                </p>

                                <p className="mt-2 text-xs text-slate-400">
                                    Source port: {result.local_endpoint.port ?? "--"}
                                </p>

                            </div>

                            <div className="flex flex-col items-center gap-2 p-3">

                                <ArrowRightLeft
                                    size={24}
                                    className={
                                        result.connected === true
                                            ? "text-emerald-400"
                                            : "text-slate-500"
                                    }
                                />

                                <DiagnosticStatus
                                    status={result.status}
                                    label={connectionLabel}
                                />

                            </div>

                            <div className="min-w-0 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">

                                <Server size={25} className="text-violet-400"/>

                                <p className="mt-3 text-xs text-slate-400">
                                    Requested Destination
                                </p>

                                <p className="mt-1 break-all font-mono text-lg text-violet-300">
                                    {result.target}
                                </p>

                                <p className="mt-2 text-xs text-slate-400">
                                    Destination port: {result.port}
                                </p>

                                <p className="mt-2 break-all text-xs text-slate-500">
                                    Confirmed peer: {
                                        result.remote_endpoint.ip_address
                                            ? `${result.remote_endpoint.ip_address}:${result.remote_endpoint.port ?? "--"}`
                                            : "--"
                                    }
                                </p>

                            </div>

                        </div>

                        <p className="mt-4 text-xs text-slate-500">
                            Service hint: {result.service_hint ?? "Unknown"}
                            {" · "}
                            Based on the destination port, not service detection.
                        </p>

                    </div>

                    {/* INTERPRETATION */}

                    <DiagnosticNotice
                        title={
                            result.connected === true
                                ? "TCP Connection Established"
                                : "TCP Connectivity Requires Attention"
                        }
                        tone={
                            result.connected === true
                                ? "success"
                                : "warning"
                        }
                    >
                        {result.connected === true
                            ? "The TCP handshake completed successfully. Application-level health and TLS were not tested."
                            : result.status === "refused"
                                ? "The connection was refused. Check whether the intended service is listening."
                                : result.status === "timeout"
                                    ? "The connection attempt exceeded its timeout. Check routing, service availability and network policy."
                                    : result.message ?? "A successful TCP connection could not be confirmed."
                        }
                    </DiagnosticNotice>

                    {/* METADATA */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <h4 className="text-sm font-semibold text-slate-200">
                            Diagnostic Metadata
                        </h4>

                        <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2">

                            {[
                                ["Started At", formatDiagnosticTimestamp(result.timestamp)],
                                ["Completed At", formatDiagnosticTimestamp(result.completed_at)],
                                ["Timeout", `${result.parameters.timeout_ms} ms`],
                                ["Attempts", String(result.parameters.attempts)],
                                ["Diagnostic ID", result.diagnostic_id],
                            ].map(([label, value]) => (
                                <div key={label} className="min-w-0">
                                    <dt className="text-slate-500">{label}</dt>
                                    <dd className="mt-1 break-all text-slate-300">
                                        {value}
                                    </dd>
                                </div>
                            ))}

                        </dl>

                    </div>

                </div>
            )}

            <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">

                <Info size={15} className="mt-0.5 shrink-0"/>

                <p>
                    This diagnostic opens one TCP connection to an
                    authorized endpoint and closes it without sending
                    application payload. It is not a port scanner.
                </p>

            </div>

        </div>
    );
}