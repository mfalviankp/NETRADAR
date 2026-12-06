import { useState } from "react";

import {
    Activity,
    AlertTriangle,
    ArrowDown,
    Clock,
    Globe,
    Info,
    Laptop,
    Network,
    Radio,
    Route,
    Router,
} from "lucide-react";

import {
    ICMP_TARGET_PRESETS,
    runTracerouteDiagnostics,
} from "../../services/diagnosticsApi";

import type {
    TracerouteHop,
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


// ==========================================
// CONFIGURATION
// ==========================================

const HOP_OPTIONS = Array.from(
    { length: 20 },
    (_, index) => index + 1,
);

const TIMEOUT_OPTIONS = [
    100,
    250,
    500,
    750,
    1000,
];


// ==========================================
// HOP VISUALIZATION UTILITIES
// ==========================================

function getHopAppearance(hop: TracerouteHop) {

    switch (hop.status) {

        case "destination":
            return {
                icon: Globe,
                color: "text-emerald-400",
                border: "border-emerald-500/30",
                background: "bg-emerald-500/10",
            };

        case "no_reply":
            return {
                icon: AlertTriangle,
                color: "text-amber-400",
                border: "border-amber-500/30",
                background: "bg-amber-500/10",
            };

        case "partial":
            return {
                icon: Router,
                color: "text-amber-400",
                border: "border-amber-500/30",
                background: "bg-amber-500/10",
            };

        default:
            return {
                icon: Router,
                color: "text-violet-400",
                border: "border-violet-500/30",
                background: "bg-violet-500/10",
            };
    }
}


function formatHopRTT(hop: TracerouteHop): string {

    if (hop.average_rtt_ms !== null) {

        return formatDiagnosticNumber(
            hop.average_rtt_ms,
            2,
            "ms",
        );
    }

    if (hop.has_bounded_rtt) {

        return "Bounded RTT";
    }

    if (hop.probes_received === 0) {

        return "No reply";
    }

    return "--";
}


// ==========================================
// COMPONENT
// ==========================================

export default function TraceroutePanel({

    execution,
    authorized,
    backendOnline,
    gateway,

}: DiagnosticPanelProps) {

    const [destination, setDestination] =
        useState("1.1.1.1");

    const [maxHops, setMaxHops] =
        useState(20);

    const [timeoutMs, setTimeoutMs] =
        useState(1000);

    const [selectedHop, setSelectedHop] =
        useState<number | null>(null);


    // ======================================
    // DESTINATION CONFIGURATION
    // ======================================

    const target = destination === "gateway"

        ? gateway

        : destination;

    const controlsDisabled =
        execution.running || !backendOnline;

    const canRun =

        authorized

        && backendOnline

        && !execution.running

        && Boolean(target)

        && Number.isInteger(maxHops)

        && maxHops >= 1

        && maxHops <= 20

        && Number.isInteger(timeoutMs)

        && timeoutMs >= 100

        && timeoutMs <= 1000;

    const maxProbes = maxHops * 3;

    const processTimeout =
        15 + maxProbes * (timeoutMs / 1000);


    // ======================================
    // TRACEROUTE RESULT
    // ======================================

    const result =

        execution.result?.type === "traceroute"

            ? execution.result

            : null;

    const hops = result?.hops ?? [];

    const activeHop =

        hops.find(
            (hop) => hop.hop === selectedHop,
        )

        ?? hops[0]

        ?? null;

    const measuredRTTs = hops
        .map((hop) => hop.average_rtt_ms)
        .filter(
            (value): value is number =>
                typeof value === "number"
                && Number.isFinite(value)
                && value >= 0,
        );

    const hasRTTData = measuredRTTs.length > 0;

    const maxRTT = Math.max(
        1,
        ...measuredRTTs,
    );


    // ======================================
    // EXECUTION HANDLERS
    // ======================================

    function resetResult() {

        execution.reset();

        setSelectedHop(null);
    }


    function handleRun() {

        if (!canRun || !target) {

            return;
        }

        setSelectedHop(null);

        void execution.run((signal) =>

            runTracerouteDiagnostics(

                {
                    authorized,
                    target,
                    max_hops: maxHops,
                    timeout_ms: timeoutMs,
                },

                signal,
            ),
        );
    }


    // ======================================
    // COMPONENT RENDER
    // ======================================

    return (

        <div className="min-w-0 space-y-6">


            {/* ==================================
                DIAGNOSTIC CONFIGURATION
            ================================== */}

            <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                <div className="flex items-center gap-2">

                    <Route
                        size={18}
                        className="text-violet-400"
                    />

                    <h4 className="text-sm font-semibold text-slate-200">

                        Route Configuration

                    </h4>

                </div>

                <div className="mt-5 space-y-4">

                    <DiagnosticField

                        label="Destination IPv4"

                        htmlFor="trace-destination"

                        description="Select a destination permitted by the diagnostic target policy."

                    >

                        <select

                            id="trace-destination"

                            value={destination}

                            disabled={controlsDisabled}

                            className={diagnosticInputClass}

                            onChange={(event) => {

                                resetResult();

                                setDestination(
                                    event.target.value,
                                );
                            }}

                        >

                            {ICMP_TARGET_PRESETS.map((preset) => (

                                <option
                                    key={preset.value}
                                    value={preset.value}
                                >

                                    {preset.label} — {preset.value}

                                </option>
                            ))}

                            <option
                                value="gateway"
                                disabled={!gateway}
                            >

                                Default Gateway — {gateway ?? "Unavailable"}

                            </option>

                        </select>

                    </DiagnosticField>


                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs text-slate-400">

                        <Radio
                            size={14}
                            className="text-violet-400"
                        />

                        Selected target:

                        <span className="font-mono text-violet-300">

                            {target ?? "Unavailable"}

                        </span>

                    </div>


                    {/* Maximum hops and timeout */}

                    <div className="grid gap-4 sm:grid-cols-2">

                        <DiagnosticField

                            label="Maximum Hops"

                            htmlFor="trace-max-hops"

                            description="Maximum TTL / hop limit."

                        >

                            <select

                                id="trace-max-hops"

                                value={maxHops}

                                disabled={controlsDisabled}

                                className={diagnosticInputClass}

                                onChange={(event) => {

                                    resetResult();

                                    setMaxHops(
                                        Number(event.target.value),
                                    );
                                }}

                            >

                                {HOP_OPTIONS.map((value) => (

                                    <option
                                        key={value}
                                        value={value}
                                    >

                                        {value} hops

                                    </option>
                                ))}

                            </select>

                        </DiagnosticField>


                        <DiagnosticField

                            label="Timeout per Probe"

                            htmlFor="trace-timeout"

                            description="Maximum waiting time for each probe."

                        >

                            <select

                                id="trace-timeout"

                                value={timeoutMs}

                                disabled={controlsDisabled}

                                className={diagnosticInputClass}

                                onChange={(event) => {

                                    resetResult();

                                    setTimeoutMs(
                                        Number(event.target.value),
                                    );
                                }}

                            >

                                {TIMEOUT_OPTIONS.map((value) => (

                                    <option
                                        key={value}
                                        value={value}
                                    >

                                        {value} ms

                                    </option>
                                ))}

                            </select>

                        </DiagnosticField>

                    </div>


                    {/* Request limits */}

                    <div className="grid grid-cols-2 gap-3">

                        <DiagnosticMetric

                            label="Maximum Probes"

                            value={maxProbes}

                            description="3 probes per hop"

                            tone="purple"

                            icon={<Radio size={15}/>}

                        />

                        <DiagnosticMetric

                            label="Process Time Limit"

                            value={formatDiagnosticNumber(
                                processTimeout,
                                2,
                                "s",
                            )}

                            description="Excludes API overhead"

                            tone="blue"

                            icon={<Clock size={15}/>}

                        />

                    </div>


                    <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">

                        <p className="text-xs text-slate-500">

                            ICMP · IPv4 · No reverse DNS

                        </p>

                        <DiagnosticRunButton

                            label="Run Traceroute"

                            running={execution.running}

                            disabled={!canRun}

                            onRun={handleRun}

                        />

                    </div>

                    {!authorized && backendOnline && (

                        <p className="text-xs text-amber-400">

                            Confirm authorization above
                            to enable the traceroute test.

                        </p>
                    )}

                </div>

            </div>


            {/* ==================================
                EMPTY RESULT STATE
            ================================== */}

            {!result
                && !execution.running
                && !execution.error && (

                <DiagnosticEmptyState

                    title="No Traceroute Results"

                    description="Run traceroute to inspect the responding hops toward an authorized destination."

                />
            )}


            {/* ==================================
                DIAGNOSTIC RESULTS
            ================================== */}

            {result && (

                <div className="space-y-5">


                    {/* Result summary */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex flex-wrap items-center justify-between gap-3">

                            <div>

                                <p className="text-xs text-slate-500">

                                    Route Destination

                                </p>

                                <p className="mt-1 font-mono text-lg text-slate-200">

                                    {result.target}

                                </p>

                            </div>

                            <DiagnosticStatus
                                status={result.status}
                            />

                        </div>

                        <p className="mt-3 text-xs leading-relaxed text-slate-400">

                            {result.message ?? "No additional information."}

                        </p>

                        {result.error && (

                            <p className="mt-2 break-words text-xs text-red-400">

                                {result.error}

                            </p>
                        )}

                        <p className="mt-3 text-xs text-slate-500">

                            Maximum hops: {result.parameters.max_hops}
                            {" · "}
                            Timeout: {result.parameters.timeout_ms} ms

                        </p>

                    </div>


                    {/* ==================================
                        SUMMARY METRICS
                    ================================== */}

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">

                        <DiagnosticMetric

                            label="Total Hops"

                            value={result.summary.total_hops}

                            description="Parsed hop records"

                            tone="purple"

                            icon={<Route size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Responded Hops"

                            value={result.summary.responded_hops}

                            description="At least one reply"

                            tone="green"

                            icon={<Router size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Unanswered Hops"

                            value={result.summary.unanswered_hops}

                            description="No replies observed"

                            tone={

                                result.summary.unanswered_hops > 0

                                    ? "amber"

                                    : "slate"
                            }

                            icon={<AlertTriangle size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Partial Hops"

                            value={result.summary.partial_hops}

                            description="Some probes unanswered"

                            tone="amber"

                            icon={<Radio size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Destination Hop"

                            value={formatDiagnosticNumber(
                                result.summary.destination_hop,
                                0,
                            )}

                            description={

                                result.destination_reached === true

                                    ? "Destination reply observed"

                                    : "Destination not confirmed"
                            }

                            tone={

                                result.destination_reached === true

                                    ? "green"

                                    : "slate"
                            }

                            icon={<Globe size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Destination RTT"

                            value={formatDiagnosticNumber(
                                result.summary.destination_rtt_ms,
                                2,
                                "ms",
                            )}

                            description="Numeric mean RTT, if available"

                            tone="cyan"

                            icon={<Activity size={16}/>}

                        />

                    </div>


                    {/* ==================================
                        NETWORK ROUTE VISUALIZATION
                    ================================== */}

                    <div className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                        <div className="flex flex-wrap items-center justify-between gap-2">

                            <div>

                                <h4 className="text-sm font-semibold text-slate-200">

                                    Network Route Visualization

                                </h4>

                                <p className="mt-1 text-xs text-slate-500">

                                    Select a hop to inspect its individual probes.

                                </p>

                            </div>

                            <DiagnosticStatus

                                status={

                                    result.destination_reached === true

                                        ? "success"

                                        : "partial"
                                }

                                label={

                                    result.destination_reached === true

                                        ? "Destination Reached"

                                        : result.destination_reached === false

                                            ? "Destination Not Confirmed"

                                            : "Reachability Unknown"
                                }

                            />

                        </div>

                        <div className="mt-5 space-y-2">


                            {/* Source device */}

                            <div className="flex items-center gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">

                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-400">

                                    <Laptop size={20}/>

                                </div>

                                <div>

                                    <p className="text-sm font-medium text-slate-200">

                                        This Device

                                    </p>

                                    <p className="mt-1 text-xs text-slate-500">

                                        Traceroute source

                                    </p>

                                </div>

                            </div>


                            {/* Intermediate and destination hops */}

                            {hops.map((hop, index) => {

                                const appearance =
                                    getHopAppearance(hop);

                                const Icon = appearance.icon;

                                const isSelected =
                                    activeHop?.hop === hop.hop;

                                const previousHop =
                                    index === 0
                                        ? 0
                                        : hops[index - 1].hop;

                                const missingRecords =

                                    Math.max(
                                        0,
                                        hop.hop - previousHop - 1,
                                    );

                                return (

                                    <div key={hop.hop}>

                                        <div className="ml-8 flex items-center gap-3 py-1">

                                            <div className="h-5 border-l border-dashed border-slate-600"/>

                                            {missingRecords > 0 && (

                                                <span className="text-xs text-slate-500">

                                                    {missingRecords} hop records unavailable

                                                </span>
                                            )}

                                        </div>

                                        <button

                                            type="button"

                                            aria-pressed={isSelected}

                                            onClick={() =>
                                                setSelectedHop(hop.hop)
                                            }

                                            className={`
                                                flex w-full min-w-0
                                                flex-wrap items-center
                                                gap-3 rounded-xl border
                                                p-3 text-left transition-colors
                                                focus-visible:outline-none
                                                focus-visible:ring-2
                                                focus-visible:ring-violet-400
                                                ${isSelected
                                                    ? "border-violet-500/50 bg-violet-500/10"
                                                    : "border-slate-800 bg-slate-900/40 hover:border-slate-600"}
                                            `}

                                        >

                                            <div
                                                className={`
                                                    flex h-10 w-10 shrink-0
                                                    items-center justify-center
                                                    rounded-full border
                                                    ${appearance.color}
                                                    ${appearance.border}
                                                    ${appearance.background}
                                                `}
                                            >

                                                <Icon size={19}/>

                                            </div>

                                            <div className="min-w-0 flex-1">

                                                <p className="text-xs text-slate-500">

                                                    Hop {hop.hop}

                                                    {hop.is_destination
                                                        ? " · Destination"
                                                        : ""}

                                                </p>

                                                <p className="mt-1 break-all font-mono text-sm font-medium text-slate-200">

                                                    {hop.ip_address
                                                        ?? "No address observed"}

                                                </p>

                                                <div className="mt-2">

                                                    <DiagnosticStatus
                                                        status={hop.status}
                                                    />

                                                </div>

                                            </div>

                                            <div className="shrink-0 text-right">

                                                <p
                                                    className={`
                                                        text-sm font-semibold
                                                        tabular-nums
                                                        ${appearance.color}
                                                    `}
                                                >

                                                    {formatHopRTT(hop)}

                                                </p>

                                                <p className="mt-1 text-xs text-slate-500">

                                                    {hop.probes_received}/{hop.probes_sent} replies

                                                </p>

                                            </div>

                                        </button>

                                    </div>
                                );
                            })}

                        </div>

                        {hops.length === 0 && (

                            <p className="mt-4 text-xs text-slate-500">

                                No hop records were collected.

                            </p>
                        )}

                        <p className="mt-5 text-xs leading-relaxed text-slate-500">

                            This visualization represents observed
                            TTL-based hop records, not a verified
                            physical network topology.

                        </p>

                    </div>


                    {/* ==================================
                        SELECTED HOP DETAILS
                    ================================== */}

                    {activeHop && (

                        <div className="rounded-xl border border-violet-500/20 bg-[#080e19] p-4 sm:p-5">

                            <div className="flex flex-wrap items-center justify-between gap-3">

                                <div>

                                    <h4 className="text-sm font-semibold text-violet-300">

                                        Hop {activeHop.hop} — Probe Details

                                    </h4>

                                    <p className="mt-1 break-all font-mono text-xs text-slate-400">

                                        {activeHop.ip_address
                                            ?? "No responding address"}

                                    </p>

                                </div>

                                <DiagnosticStatus
                                    status={activeHop.status}
                                />

                            </div>

                            <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">

                                {activeHop.probes.map((probe) => (

                                    <div

                                        key={probe.sequence}

                                        className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/50 p-3"

                                    >

                                        <p className="text-xs text-slate-500">

                                            Probe {probe.sequence}

                                        </p>

                                        <p
                                            className={`
                                                mt-2 break-words
                                                text-sm font-semibold
                                                tabular-nums sm:text-lg
                                                ${probe.status === "reply"
                                                    ? "text-cyan-400"
                                                    : "text-amber-400"}
                                            `}
                                        >

                                            {probe.status === "no_reply"

                                                ? "No reply"

                                                : probe.display}

                                        </p>

                                        <p className="mt-1 text-[10px] text-slate-500">

                                            {probe.status.replaceAll("_", " ")}

                                        </p>

                                    </div>
                                ))}

                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">

                                <DiagnosticMetric

                                    label="Average RTT"

                                    value={formatDiagnosticNumber(
                                        activeHop.average_rtt_ms,
                                        2,
                                        "ms",
                                    )}

                                />

                                <DiagnosticMetric

                                    label="Minimum RTT"

                                    value={formatDiagnosticNumber(
                                        activeHop.min_rtt_ms,
                                        2,
                                        "ms",
                                    )}

                                    tone="blue"

                                />

                                <DiagnosticMetric

                                    label="Maximum RTT"

                                    value={formatDiagnosticNumber(
                                        activeHop.max_rtt_ms,
                                        2,
                                        "ms",
                                    )}

                                    tone="purple"

                                />

                            </div>

                            {activeHop.has_bounded_rtt && (

                                <div className="mt-4">

                                    <DiagnosticNotice

                                        title="Bounded RTT Measurement"

                                        tone="info"

                                    >

                                        The collector reported an RTT
                                        upper bound, such as {"<1 ms"}.
                                        Exact averages are unavailable
                                        for this hop.

                                    </DiagnosticNotice>

                                </div>
                            )}

                        </div>
                    )}


                    {/* ==================================
                        HOP RTT COMPARISON
                    ================================== */}

                    <div className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                        <h4 className="text-sm font-semibold text-slate-200">

                            Hop RTT Comparison

                        </h4>

                        <p className="mt-1 text-xs text-slate-500">

                            Compare numeric average RTT for observed hops.

                        </p>

                        {hasRTTData ? (

                            <div className="mt-5 space-y-4">

                                {hops.map((hop) => {

                                    const rtt = hop.average_rtt_ms;

                                    const validRTT =

                                        typeof rtt === "number"

                                        && Number.isFinite(rtt)

                                        && rtt >= 0;

                                    const width = validRTT

                                        ? (rtt / maxRTT) * 100

                                        : 0;

                                    return (

                                        <div
                                            key={hop.hop}
                                            className="space-y-2"
                                        >

                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">

                                                <span className="text-slate-400">

                                                    Hop {hop.hop}

                                                    {" · "}

                                                    <span className="font-mono text-slate-500">

                                                        {hop.ip_address ?? "Unknown"}

                                                    </span>

                                                </span>

                                                <span
                                                    className={`
                                                        font-mono
                                                        ${validRTT
                                                            ? "text-violet-300"
                                                            : "text-slate-500"}
                                                    `}
                                                >

                                                    {formatHopRTT(hop)}

                                                </span>

                                            </div>

                                            <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">

                                                {validRTT && (

                                                    <div

                                                        className={`
                                                            h-full rounded-full
                                                            ${hop.is_destination
                                                                ? "bg-emerald-500"
                                                                : "bg-violet-500"}
                                                        `}

                                                        style={{
                                                            width: `${width}%`,
                                                        }}

                                                    />
                                                )}

                                            </div>

                                        </div>
                                    );
                                })}

                            </div>

                        ) : (

                            <p className="mt-5 rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">

                                No exact numeric RTT averages
                                are available for comparison.

                            </p>
                        )}

                        <p className="mt-5 text-xs leading-relaxed text-slate-500">

                            RTT values are round-trip measurements
                            from the source to each hop. They are not
                            link delays between adjacent routers.

                        </p>

                    </div>


                    {/* ==================================
                        COMPLETE HOP TABLE
                    ================================== */}

                    <div className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                        <div className="flex flex-wrap items-center justify-between gap-2">

                            <h4 className="text-sm font-semibold text-slate-200">

                                Traceroute Hop Records

                            </h4>

                            <span className="text-xs text-slate-500">

                                {hops.length} records

                            </span>

                        </div>

                        {hops.length > 0 ? (

                            <div className="mt-4 overflow-x-auto">

                                <table className="w-full min-w-[720px] text-left text-xs">

                                    <thead className="border-b border-slate-800 text-slate-500">

                                        <tr>

                                            {[
                                                "Hop",
                                                "IP Address",
                                                "Probe 1",
                                                "Probe 2",
                                                "Probe 3",
                                                "Avg. RTT",
                                                "Status",
                                            ].map((heading) => (

                                                <th
                                                    key={heading}
                                                    className="whitespace-nowrap px-3 py-3 font-medium"
                                                >

                                                    {heading}

                                                </th>
                                            ))}

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {hops.map((hop) => (

                                            <tr

                                                key={hop.hop}

                                                className={`
                                                    border-b border-slate-800/70
                                                    ${activeHop?.hop === hop.hop
                                                        ? "bg-violet-500/5"
                                                        : "hover:bg-slate-900/50"}
                                                `}

                                            >

                                                <td className="px-3 py-3">

                                                    <button

                                                        type="button"

                                                        onClick={() =>
                                                            setSelectedHop(hop.hop)
                                                        }

                                                        className="font-mono text-violet-400 hover:underline"

                                                    >

                                                        #{hop.hop}

                                                    </button>

                                                </td>

                                                <td className="whitespace-nowrap px-3 py-3 font-mono text-slate-300">

                                                    {hop.ip_address ?? "--"}

                                                </td>

                                                {[1, 2, 3].map((sequence) => {

                                                    const probe = hop.probes.find(
                                                        (item) =>
                                                            item.sequence === sequence,
                                                    );

                                                    return (

                                                        <td

                                                            key={sequence}

                                                            className={`
                                                                whitespace-nowrap
                                                                px-3 py-3 font-mono
                                                                ${probe?.status === "reply"
                                                                    ? "text-slate-300"
                                                                    : "text-amber-400"}
                                                            `}

                                                        >

                                                            {probe?.display ?? "--"}

                                                        </td>
                                                    );
                                                })}

                                                <td className="whitespace-nowrap px-3 py-3 font-mono text-cyan-400">

                                                    {formatHopRTT(hop)}

                                                </td>

                                                <td className="px-3 py-3">

                                                    <DiagnosticStatus
                                                        status={hop.status}
                                                    />

                                                </td>

                                            </tr>
                                        ))}

                                    </tbody>

                                </table>

                            </div>

                        ) : (

                            <p className="mt-4 text-xs text-slate-500">

                                No individual hop records were collected.

                            </p>
                        )}

                    </div>


                    {/* ==================================
                        DIAGNOSTIC INTERPRETATION
                    ================================== */}

                    {result.status === "unavailable" ? (

                        <DiagnosticNotice

                            title="Traceroute Unavailable"

                            tone="warning"

                        >

                            The collector could not complete
                            the operation. Check the backend
                            and repeat the diagnostic.

                        </DiagnosticNotice>

                    ) : result.destination_reached === true ? (

                        <DiagnosticNotice

                            title={

                                result.status === "partial"

                                    ? "Destination Observed — Partial Result"

                                    : "Destination Reply Observed"
                            }

                            tone={

                                result.status === "partial"

                                    ? "warning"

                                    : "success"
                            }

                        >

                            A reply from the destination was
                            identified in the collected output.
                            Unanswered intermediate probes do not
                            necessarily indicate forwarding failure.

                        </DiagnosticNotice>

                    ) : (

                        <DiagnosticNotice

                            title="Destination Not Confirmed"

                            tone="warning"

                        >

                            A destination reply was not confirmed.
                            The configured hop limit, ICMP filtering,
                            routing, or network conditions may
                            affect the result.

                        </DiagnosticNotice>
                    )}

                    {result.summary.unanswered_hops > 0 && (

                        <DiagnosticNotice

                            title="Unanswered Intermediate Probes"

                            tone="info"

                        >

                            Some hops did not send observable
                            ICMP replies. This does not establish
                            packet loss for forwarded traffic.

                        </DiagnosticNotice>
                    )}


                    {/* ==================================
                        DIAGNOSTIC METADATA
                    ================================== */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex items-center gap-2">

                            <Clock
                                size={16}
                                className="text-slate-400"
                            />

                            <h4 className="text-sm font-semibold text-slate-300">

                                Diagnostic Metadata

                            </h4>

                        </div>

                        <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2">

                            {[
                                {
                                    label: "Started At",
                                    value: formatDiagnosticTimestamp(
                                        result.timestamp,
                                    ),
                                },
                                {
                                    label: "Completed At",
                                    value: formatDiagnosticTimestamp(
                                        result.completed_at,
                                    ),
                                },
                                {
                                    label: "Total Duration",
                                    value: formatDiagnosticNumber(
                                        result.duration_ms,
                                        2,
                                        "ms",
                                    ),
                                },
                                {
                                    label: "Probes per Hop",
                                    value: String(
                                        result.parameters.probes_per_hop,
                                    ),
                                },
                                {
                                    label: "Protocol",
                                    value: result.protocol,
                                },
                                {
                                    label: "Hostname Resolution",
                                    value: result.parameters.resolve_hostnames
                                        ? "Enabled"
                                        : "Disabled",
                                },
                            ].map((item) => (

                                <div key={item.label}>

                                    <dt className="text-slate-500">

                                        {item.label}

                                    </dt>

                                    <dd className="mt-1 text-slate-300">

                                        {item.value}

                                    </dd>

                                </div>
                            ))}

                            <div className="min-w-0 sm:col-span-2">

                                <dt className="text-slate-500">

                                    Diagnostic ID

                                </dt>

                                <dd className="mt-1 break-all font-mono text-slate-400">

                                    {result.diagnostic_id}

                                </dd>

                            </div>

                        </dl>

                    </div>

                </div>
            )}


            {/* ==================================
                TECHNICAL FOOTNOTE
            ================================== */}

            <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">

                <Info
                    size={15}
                    className="mt-0.5 shrink-0"
                />

                <p>

                    Traceroute identifies responding TTL-based
                    hops. Network paths may change, and some
                    routers do not reply to diagnostic probes.
                    Hop RTT values must not be summed to calculate
                    end-to-end latency.

                </p>

            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600">

                <Network size={14}/>

                <ArrowDown size={12}/>

                Observed route · On-demand diagnostics

            </div>

        </div>
    );
}
