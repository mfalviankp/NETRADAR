import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    CircleHelp,
    Clock,
    Globe,
    HeartPulse,
    Laptop,
    Network,
    Router,
    ShieldCheck,
    XCircle,
} from "lucide-react";

import {
    runHealthAssessment,
} from "../../services/diagnosticsApi";

import type {
    CheckStatus,
    HealthStatus,
} from "../../services/diagnosticsApi";

import {
    DiagnosticEmptyState,
    DiagnosticMetric,
    DiagnosticNotice,
    DiagnosticRunButton,
    DiagnosticStatus,
    formatDiagnosticNumber,
    formatDiagnosticTimestamp,
} from "./DiagnosticsShared";

import type {
    DiagnosticPanelProps,
} from "./DiagnosticsShared";

const HEALTH_STYLES: Record<HealthStatus, {
    color: string;
    border: string;
    background: string;
    stroke: string;
}> = {
    healthy: {
        color: "text-emerald-400",
        border: "border-emerald-500/30",
        background: "bg-emerald-500/5",
        stroke: "#22c55e",
    },
    warning: {
        color: "text-amber-400",
        border: "border-amber-500/30",
        background: "bg-amber-500/5",
        stroke: "#f59e0b",
    },
    critical: {
        color: "text-red-400",
        border: "border-red-500/30",
        background: "bg-red-500/5",
        stroke: "#ef4444",
    },
    unknown: {
        color: "text-slate-400",
        border: "border-slate-700",
        background: "bg-slate-800/30",
        stroke: "#94a3b8",
    },
};

const CHECK_ICONS = {
    pass: CheckCircle2,
    warning: AlertTriangle,
    fail: XCircle,
    unknown: CircleHelp,
};

const CHECK_COLORS: Record<CheckStatus, string> = {
    pass: "text-emerald-400",
    warning: "text-amber-400",
    fail: "text-red-400",
    unknown: "text-slate-400",
};

const TESTS = [
    { name: "Loopback", description: "Local network stack", icon: Laptop },
    { name: "Default Gateway", description: "Current Wi-Fi gateway", icon: Router },
    { name: "Internet ICMP", description: "1.1.1.1", icon: Activity },
    { name: "DNS Resolution", description: "example.com — A record", icon: Globe },
    { name: "TCP Connectivity", description: "1.1.1.1:443", icon: Network },
];

function formatEvidence(value: unknown): string {
    if (value === null || value === undefined) return "--";
    if (typeof value === "object") return JSON.stringify(value) ?? "--";
    return String(value);
}

export default function HealthAssessmentPanel({
    execution,
    authorized,
    backendOnline,
    gateway,
}: DiagnosticPanelProps) {

    const result =
        execution.result?.type === "health_assessment"
            ? execution.result
            : null;

    const canRun =
        authorized && backendOnline && !execution.running;

    function handleRun() {
        if (!canRun) return;

        void execution.run((signal) =>
            runHealthAssessment({ authorized }, signal),
        );
    }

    const health = result?.health_status ?? "unknown";
    const appearance = HEALTH_STYLES[health];

    const total = result?.summary.total_checks ?? 0;
    const passed = result?.summary.passed ?? 0;
    const ratio = total > 0 ? Math.min(1, passed / total) : 0;
    const circumference = 2 * Math.PI * 42;

    return (
        <div className="min-w-0 space-y-6">

            {/* ASSESSMENT CONFIGURATION */}

            <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

                <div className="flex items-center gap-2">
                    <HeartPulse size={20} className="text-emerald-400"/>
                    <h4 className="text-sm font-semibold text-slate-200">
                        Comprehensive Network Assessment
                    </h4>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    Run five connectivity checks and correlate their
                    results using the NETRADAR rule-based engine.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">

                    {TESTS.map((test) => {
                        const Icon = test.icon;

                        return (
                            <div
                                key={test.name}
                                className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
                            >
                                <Icon size={20} className="shrink-0 text-cyan-400"/>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-200">
                                        {test.name}
                                    </p>
                                    <p className="mt-1 break-words text-xs text-slate-500">
                                        {test.name === "Default Gateway"
                                            ? gateway ?? "Not currently detected"
                                            : test.description}
                                    </p>
                                </div>
                            </div>
                        );
                    })}

                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">

                    <p className="text-xs text-slate-500">
                        Sequential tests · Rule-based interpretation
                    </p>

                    <DiagnosticRunButton
                        label="Run Network Health Assessment"
                        running={execution.running}
                        disabled={!canRun}
                        onRun={handleRun}
                    />

                </div>

                {!authorized && backendOnline && (
                    <p className="mt-3 text-xs text-amber-400">
                        Confirm authorization before starting the assessment.
                    </p>
                )}

            </div>

            {!result && !execution.running && !execution.error && (
                <DiagnosticEmptyState
                    title="No Health Assessment"
                    description="Run the assessment to obtain connectivity findings and troubleshooting recommendations."
                />
            )}

            {result && (
                <div className="space-y-5">

                    {/* OVERALL HEALTH */}

                    <div className={`rounded-2xl border p-5 ${appearance.border} ${appearance.background}`}>

                        <div className="flex flex-wrap items-center justify-between gap-5">

                            <div className="min-w-0 flex-1">

                                <p className="text-xs text-slate-400">
                                    Overall Network Health
                                </p>

                                <p className={`mt-2 text-3xl font-bold capitalize ${appearance.color}`}>
                                    {health}
                                </p>

                                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                                    {result.message}
                                </p>

                                <p className="mt-3 text-xs text-slate-500">
                                    Assessment completed: {
                                        formatDiagnosticTimestamp(result.completed_at)
                                    }
                                </p>

                            </div>

                            <svg
                                viewBox="0 0 100 100"
                                className="h-28 w-28 shrink-0"
                                role="img"
                                aria-label={`${passed} of ${total} checks passed`}
                            >
                                <circle
                                    cx="50"
                                    cy="50"
                                    r="42"
                                    fill="none"
                                    stroke="#1e293b"
                                    strokeWidth="8"
                                />

                                <circle
                                    cx="50"
                                    cy="50"
                                    r="42"
                                    fill="none"
                                    stroke={appearance.stroke}
                                    strokeWidth="8"
                                    strokeLinecap="round"
                                    strokeDasharray={`${circumference * ratio} ${circumference}`}
                                    transform="rotate(-90 50 50)"
                                />

                                <text
                                    x="50"
                                    y="51"
                                    textAnchor="middle"
                                    fontSize="20"
                                    fontWeight="bold"
                                    fill="#e2e8f0"
                                >
                                    {passed}/{total}
                                </text>

                                <text
                                    x="50"
                                    y="66"
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill="#94a3b8"
                                >
                                    Passed
                                </text>
                            </svg>

                        </div>

                    </div>

                    {/* SUMMARY */}

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">

                        <DiagnosticMetric
                            label="Passed"
                            value={result.summary.passed}
                            tone="green"
                        />

                        <DiagnosticMetric
                            label="Warnings"
                            value={result.summary.warnings}
                            tone="amber"
                        />

                        <DiagnosticMetric
                            label="Failed"
                            value={result.summary.failed}
                            tone="red"
                        />

                        <DiagnosticMetric
                            label="Unknown"
                            value={result.summary.unknown}
                            tone="slate"
                        />

                    </div>

                    {/* INDIVIDUAL CHECKS */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

                        <h4 className="text-sm font-semibold text-slate-200">
                            Connectivity Check Results
                        </h4>

                        <div className="mt-4 space-y-3">

                            {result.checks.map((check) => {

                                const Icon =
                                    CHECK_ICONS[check.status] ?? CircleHelp;

                                return (
                                    <div
                                        key={check.name}
                                        className="rounded-xl border border-slate-800 bg-slate-900/40 p-4"
                                    >

                                        <div className="flex flex-wrap items-center justify-between gap-3">

                                            <div className="flex items-center gap-3">

                                                <Icon
                                                    size={21}
                                                    className={CHECK_COLORS[check.status]}
                                                />

                                                <h5 className="text-sm font-medium text-slate-200">
                                                    {check.name}
                                                </h5>

                                            </div>

                                            <DiagnosticStatus status={check.status}/>

                                        </div>

                                        <p className="mt-3 text-xs leading-relaxed text-slate-400">
                                            {check.message}
                                        </p>

                                        <details className="mt-3 rounded-lg border border-slate-800 p-3">

                                            <summary className="cursor-pointer text-xs text-cyan-400">
                                                View diagnostic evidence
                                            </summary>

                                            <dl className="mt-3 grid gap-3 sm:grid-cols-2">

                                                {Object.entries(check.evidence).map(([key, value]) => (
                                                    <div key={key} className="min-w-0">
                                                        <dt className="break-all text-[11px] capitalize text-slate-500">
                                                            {key.replaceAll("_", " ")}
                                                        </dt>
                                                        <dd className="mt-1 break-all font-mono text-xs text-slate-300">
                                                            {formatEvidence(value)}
                                                        </dd>
                                                    </div>
                                                ))}

                                            </dl>

                                        </details>

                                    </div>
                                );
                            })}

                        </div>

                    </div>

                    {/* FINDINGS */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

                        <div className="flex items-center gap-2">
                            <ShieldCheck size={19} className="text-cyan-400"/>
                            <h4 className="text-sm font-semibold text-slate-200">
                                Diagnostic Findings & Recommendations
                            </h4>
                        </div>

                        <div className="mt-4 space-y-3">

                            {result.findings.length === 0 ? (

                                <DiagnosticNotice
                                    title="No Findings Reported"
                                    tone={health === "healthy" ? "success" : "info"}
                                >
                                    No issues were reported by the configured
                                    assessment rules.
                                </DiagnosticNotice>

                            ) : result.findings.map((finding, index) => (

                                <div
                                    key={`${finding.category}-${index}`}
                                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-4"
                                >

                                    <div className="flex flex-wrap items-center justify-between gap-2">

                                        <p className="text-sm font-semibold text-slate-200">
                                            {finding.category}
                                        </p>

                                        <DiagnosticStatus status={finding.severity}/>

                                    </div>

                                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                                        {finding.message}
                                    </p>

                                    {finding.recommendation && (
                                        <div className="mt-4 border-t border-slate-800 pt-3">
                                            <p className="text-xs font-semibold text-cyan-400">
                                                Recommended Action
                                            </p>
                                            <p className="mt-2 text-xs leading-relaxed text-slate-300">
                                                {finding.recommendation}
                                            </p>
                                        </div>
                                    )}

                                </div>
                            ))}

                        </div>

                    </div>

                    {/* THRESHOLDS */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-5">

                        <h4 className="text-sm font-semibold text-slate-200">
                            Assessment Thresholds
                        </h4>

                        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">

                            {Object.entries(result.thresholds).map(([key, value]) => (
                                <div key={key} className="rounded-lg border border-slate-800 p-3">
                                    <dt className="text-xs capitalize text-slate-500">
                                        {key.replaceAll("_", " ")}
                                    </dt>
                                    <dd className="mt-2 font-mono text-sm text-slate-200">
                                        {formatDiagnosticNumber(value, 2)}
                                    </dd>
                                </div>
                            ))}

                        </dl>

                        <p className="mt-4 text-xs text-slate-500">
                            Configured heuristic thresholds, not universal network quality standards.
                        </p>

                    </div>

                    {/* METADATA */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex items-center gap-2">
                            <Clock size={16} className="text-slate-400"/>
                            <h4 className="text-sm font-semibold text-slate-200">
                                Assessment Metadata
                            </h4>
                        </div>

                        <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2">

                            {[
                                ["Method", result.method],
                                ["Interface", result.network.interface ?? "--"],
                                ["Gateway", result.network.gateway ?? "--"],
                                ["Duration", formatDiagnosticNumber(result.duration_ms, 2, "ms")],
                                ["Started At", formatDiagnosticTimestamp(result.timestamp)],
                                ["Completed At", formatDiagnosticTimestamp(result.completed_at)],
                                ["Diagnostic ID", result.diagnostic_id],
                            ].map(([label, value]) => (
                                <div key={label} className="min-w-0">
                                    <dt className="text-slate-500">{label}</dt>
                                    <dd className="mt-1 break-all text-slate-300">{value}</dd>
                                </div>
                            ))}

                        </dl>

                    </div>

                    <DiagnosticNotice title="Assessment Limitations" tone="info">
                        This assessment describes the configured tests only.
                        It does not prove that every internet service is
                        reachable or identify the root cause of every issue.
                        Tests may use different operating system routes.
                    </DiagnosticNotice>

                </div>
            )}

        </div>
    );
}