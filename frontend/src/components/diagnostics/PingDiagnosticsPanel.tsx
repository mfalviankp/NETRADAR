import { useState } from "react";

import {
    Activity,
    ArrowDown,
    ArrowUp,
    Clock,
    Globe,
    Info,
    Radio,
    Waves,
} from "lucide-react";

import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import {
    ICMP_TARGET_PRESETS,
    runPingDiagnostics,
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

const PACKET_COUNTS = [
    2, 3, 4, 5, 6, 7, 8, 9, 10,
];

const TIMEOUT_OPTIONS = [
    100, 250, 500, 1000, 1500, 2000,
];


// ==========================================
// PING DIAGNOSTICS COMPONENT
// ==========================================

export default function PingDiagnosticsPanel({

    execution,
    authorized,
    backendOnline,
    gateway,

}: DiagnosticPanelProps) {

    const [destination, setDestination] =
        useState("1.1.1.1");

    const [count, setCount] =
        useState(5);

    const [timeoutMs, setTimeoutMs] =
        useState(1000);


    // ======================================
    // RESOLVE SELECTED DESTINATION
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

        && Number.isInteger(count)

        && count >= 2

        && count <= 10

        && Number.isInteger(timeoutMs)

        && timeoutMs >= 100

        && timeoutMs <= 2000;


    // ======================================
    // SELECT PING RESULT
    // ======================================

    const result =

        execution.result?.type === "ping"

            ? execution.result

            : null;

    const samples = result?.samples ?? [];

    const chartData = samples.map((sample) => ({

        packet: `P${sample.sequence}`,

        rtt:

            sample.status === "Success"

                ? sample.rtt_ms

                : null,
    }));

    const hasRTTData = chartData.some(

        (point) =>

            typeof point.rtt === "number"

            && Number.isFinite(point.rtt),
    );


    // ======================================
    // RUN PING DIAGNOSTICS
    // ======================================

    function handleRun() {

        if (!canRun || !target) {

            return;
        }

        void execution.run((signal) =>

            runPingDiagnostics(

                {
                    authorized,
                    target,
                    count,
                    timeout_ms: timeoutMs,
                },

                signal,
            ),
        );
    }


    // ======================================
    // INPUT CHANGE HANDLERS
    // ======================================

    function handleDestinationChange(
        value: string,
    ) {

        if (execution.running) return;

        execution.reset();

        setDestination(value);
    }


    function handleCountChange(
        value: number,
    ) {

        if (execution.running) return;

        execution.reset();

        setCount(value);
    }


    function handleTimeoutChange(
        value: number,
    ) {

        if (execution.running) return;

        execution.reset();

        setTimeoutMs(value);
    }


    // ======================================
    // PACKET LOSS TONE
    // ======================================

    const lossTone =

        result?.packet_loss_percent == null

            ? "slate"

            : result.packet_loss_percent === 0

                ? "green"

                : result.packet_loss_percent === 100

                    ? "red"

                    : "amber";


    // ======================================
    // COMPONENT RENDER
    // ======================================

    return (

        <div className="min-w-0 space-y-6">


            {/* ==================================
                DIAGNOSTIC CONFIGURATION
            ================================== */}

            <div
                className="
                    rounded-xl border border-slate-800
                    bg-[#080e19] p-4 sm:p-5
                "
            >

                <div className="flex items-center gap-2">

                    <Globe
                        size={18}
                        className="text-cyan-400"
                    />

                    <h4 className="text-sm font-semibold text-slate-200">

                        Diagnostic Configuration

                    </h4>

                </div>

                <div className="mt-5 space-y-4">

                    <DiagnosticField

                        label="Destination IPv4"

                        htmlFor="ping-destination"

                        description="Choose a destination permitted by the NETRADAR diagnostic policy."

                    >

                        <select

                            id="ping-destination"

                            value={destination}

                            disabled={controlsDisabled}

                            onChange={(event) =>
                                handleDestinationChange(
                                    event.target.value,
                                )
                            }

                            className={diagnosticInputClass}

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


                    {/* Selected target */}

                    <div
                        className="
                            flex flex-wrap items-center gap-2
                            rounded-lg border border-slate-800
                            bg-slate-900/50 px-3 py-2
                            text-xs text-slate-400
                        "
                    >

                        <Radio
                            size={14}
                            className="text-cyan-400"
                        />

                        Selected target:

                        <span className="font-mono text-cyan-300">

                            {target ?? "Unavailable"}

                        </span>

                    </div>


                    {/* Diagnostic parameters */}

                    <div className="grid gap-4 sm:grid-cols-2">

                        <DiagnosticField

                            label="Packet Count"

                            htmlFor="ping-count"

                            description="Number of ICMP echo requests."

                        >

                            <select

                                id="ping-count"

                                value={count}

                                disabled={controlsDisabled}

                                onChange={(event) =>
                                    handleCountChange(
                                        Number(event.target.value),
                                    )
                                }

                                className={diagnosticInputClass}

                            >

                                {PACKET_COUNTS.map((value) => (

                                    <option
                                        key={value}
                                        value={value}
                                    >

                                        {value} packets

                                    </option>
                                ))}

                            </select>

                        </DiagnosticField>


                        <DiagnosticField

                            label="Timeout per Packet"

                            htmlFor="ping-timeout"

                            description="Maximum waiting time for each reply."

                        >

                            <select

                                id="ping-timeout"

                                value={timeoutMs}

                                disabled={controlsDisabled}

                                onChange={(event) =>
                                    handleTimeoutChange(
                                        Number(event.target.value),
                                    )
                                }

                                className={diagnosticInputClass}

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


                    {/* Execution controls */}

                    <div
                        className="
                            flex flex-col gap-3
                            border-t border-slate-800 pt-4
                            sm:flex-row sm:items-center
                            sm:justify-between
                        "
                    >

                        <div className="text-xs text-slate-500">

                            Protocol: ICMP · IPv4

                        </div>

                        <DiagnosticRunButton

                            label="Run Ping Diagnostics"

                            running={execution.running}

                            disabled={!canRun}

                            onRun={handleRun}

                        />

                    </div>

                    {!authorized && backendOnline && (

                        <p className="text-xs text-amber-400">

                            Confirm authorization above
                            to enable the diagnostic test.

                        </p>
                    )}

                </div>

            </div>


            {/* ==================================
                EMPTY RESULT STATE
            ================================== */}

            {!result && !execution.running && !execution.error && (

                <DiagnosticEmptyState

                    title="No Ping Results"

                    description="Select an authorized destination and run Ping Diagnostics to measure network quality."

                />
            )}


            {/* ==================================
                DIAGNOSTIC RESULTS
            ================================== */}

            {result && (

                <div className="space-y-5">


                    {/* Result summary */}

                    <div
                        className="
                            rounded-xl border border-slate-800
                            bg-[#080e19] p-4
                        "
                    >

                        <div
                            className="
                                flex flex-wrap items-center
                                justify-between gap-3
                            "
                        >

                            <div>

                                <p className="text-xs text-slate-500">

                                    Diagnostic Destination

                                </p>

                                <p className="mt-1 font-mono text-lg text-slate-200">

                                    {result.target}

                                </p>

                            </div>

                            <DiagnosticStatus status={result.status}/>

                        </div>

                        <p
                            className="
                                mt-3 text-xs leading-relaxed
                                text-slate-400
                            "
                        >

                            {result.message ?? "No additional information."}

                        </p>

                        {result.error && (

                            <p className="mt-2 text-xs text-red-400">

                                {result.error}

                            </p>
                        )}

                        <p className="mt-3 text-xs text-slate-500">

                            Requested: {result.parameters.count} packets
                            {" · "}
                            Timeout: {result.parameters.timeout_ms} ms

                        </p>

                    </div>


                    {/* ==================================
                        METRIC CARDS
                    ================================== */}

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">

                        <DiagnosticMetric

                            label="Average RTT"

                            value={formatDiagnosticNumber(
                                result.latency_ms,
                                2,
                                "ms",
                            )}

                            description="Mean round-trip time"

                            tone="cyan"

                            icon={<Activity size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Packet Loss"

                            value={formatDiagnosticNumber(
                                result.packet_loss_percent,
                                2,
                                "%",
                            )}

                            description="Unanswered ICMP probes"

                            tone={lossTone}

                            icon={<Radio size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Minimum RTT"

                            value={formatDiagnosticNumber(
                                result.min_latency_ms,
                                2,
                                "ms",
                            )}

                            description="Fastest successful reply"

                            tone="blue"

                            icon={<ArrowDown size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Maximum RTT"

                            value={formatDiagnosticNumber(
                                result.max_latency_ms,
                                2,
                                "ms",
                            )}

                            description="Slowest successful reply"

                            tone="amber"

                            icon={<ArrowUp size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Jitter"

                            value={formatDiagnosticNumber(
                                result.jitter_ms,
                                2,
                                "ms",
                            )}

                            description="Adjacent RTT variation"

                            tone="purple"

                            icon={<Waves size={16}/>}

                        />

                        <DiagnosticMetric

                            label="Packets Received"

                            value={

                                result.packets_received == null

                                || result.packets_sent == null

                                    ? "--"

                                    : `${result.packets_received}/${result.packets_sent}`
                            }

                            description="Successful replies / sent"

                            tone={

                                result.packets_received == null

                                    ? "slate"

                                    : result.packets_received === result.packets_sent

                                        ? "green"

                                        : "amber"
                            }

                            icon={<Radio size={16}/>}

                        />

                    </div>


                    {/* ==================================
                        RTT CHART
                    ================================== */}

                    <div
                        className="
                            min-w-0 rounded-xl border
                            border-slate-800 bg-[#080e19]
                            p-4 sm:p-5
                        "
                    >

                        <h4 className="text-sm font-semibold text-slate-200">

                            Round Trip Time Analysis

                        </h4>

                        <p className="mt-1 text-xs text-slate-500">

                            RTT measurements for each ICMP probe.

                        </p>

                        {hasRTTData ? (

                            <div className="mt-5 h-64 min-w-0 w-full">

                                <ResponsiveContainer
                                    width="100%"
                                    height="100%"
                                >

                                    <LineChart

                                        data={chartData}

                                        margin={{
                                            top: 10,
                                            right: 15,
                                            bottom: 5,
                                            left: 0,
                                        }}

                                    >

                                        <CartesianGrid

                                            stroke="#1e293b"

                                            strokeDasharray="4 4"

                                            vertical={false}

                                        />

                                        <XAxis

                                            dataKey="packet"

                                            stroke="#64748b"

                                            fontSize={11}

                                            tickLine={false}

                                            axisLine={false}

                                        />

                                        <YAxis

                                            stroke="#64748b"

                                            fontSize={11}

                                            tickLine={false}

                                            axisLine={false}

                                            domain={[0, "auto"]}

                                            unit=" ms"

                                            width={65}

                                        />

                                        <Tooltip

                                            contentStyle={{
                                                backgroundColor: "#101827",
                                                border: "1px solid #334155",
                                                borderRadius: "10px",
                                                color: "#e2e8f0",
                                                fontSize: "12px",
                                            }}

                                            labelStyle={{
                                                color: "#94a3b8",
                                            }}

                                        />

                                        <Line

                                            type="linear"

                                            dataKey="rtt"

                                            name="Round-trip time"

                                            unit=" ms"

                                            stroke="#22d3ee"

                                            strokeWidth={2.5}

                                            dot={{
                                                r: 4,
                                                fill: "#22d3ee",
                                                strokeWidth: 0,
                                            }}

                                            activeDot={{ r: 6 }}

                                            connectNulls={false}

                                            isAnimationActive={false}

                                        />

                                    </LineChart>

                                </ResponsiveContainer>

                            </div>

                        ) : (

                            <div
                                className="
                                    mt-4 flex min-h-40 items-center
                                    justify-center rounded-xl
                                    border border-dashed border-slate-700
                                    p-5 text-center text-xs text-slate-500
                                "
                            >

                                No successful RTT measurements
                                are available for visualization.

                            </div>
                        )}

                        <div
                            className="
                                mt-4 flex items-center justify-center
                                gap-2 text-xs text-slate-500
                            "
                        >

                            <span className="h-2 w-2 rounded-full bg-cyan-400"/>

                            Round-trip time (ms)

                        </div>

                    </div>


                    {/* ==================================
                        ICMP PROBE RESULTS
                    ================================== */}

                    <div
                        className="
                            min-w-0 rounded-xl border
                            border-slate-800 bg-[#080e19]
                            p-4 sm:p-5
                        "
                    >

                        <div
                            className="
                                flex flex-wrap items-center
                                justify-between gap-2
                            "
                        >

                            <h4 className="text-sm font-semibold text-slate-200">

                                ICMP Probe Results

                            </h4>

                            <span className="text-xs text-slate-500">

                                {samples.length} samples

                            </span>

                        </div>

                        {samples.length > 0 ? (

                            <div className="mt-4 overflow-x-auto">

                                <table className="w-full min-w-80 text-left text-xs">

                                    <thead className="border-b border-slate-800 text-slate-500">

                                        <tr>

                                            <th className="px-3 py-3 font-medium">

                                                Sequence

                                            </th>

                                            <th className="px-3 py-3 font-medium">

                                                Status

                                            </th>

                                            <th className="px-3 py-3 text-right font-medium">

                                                RTT

                                            </th>

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {samples.map((sample) => (

                                            <tr

                                                key={sample.sequence}

                                                className="
                                                    border-b border-slate-800/70
                                                    hover:bg-slate-900/50
                                                "

                                            >

                                                <td className="px-3 py-3 font-mono text-slate-300">

                                                    #{sample.sequence}

                                                </td>

                                                <td className="px-3 py-3">

                                                    <DiagnosticStatus

                                                        status={

                                                            sample.status === "Success"

                                                                ? "success"

                                                                : "warning"
                                                        }

                                                        label={sample.status}

                                                    />

                                                </td>

                                                <td className="px-3 py-3 text-right font-mono text-slate-300">

                                                    {formatDiagnosticNumber(
                                                        sample.status === "Success"
                                                            ? sample.rtt_ms
                                                            : null,
                                                        2,
                                                        "ms",
                                                    )}

                                                </td>

                                            </tr>
                                        ))}

                                    </tbody>

                                </table>

                            </div>

                        ) : (

                            <p className="mt-4 text-xs text-slate-500">

                                No individual probe records were collected.

                            </p>
                        )}

                    </div>


                    {/* ==================================
                        MEASUREMENT INTERPRETATION
                    ================================== */}

                    {result.status === "no_reply" ? (

                        <DiagnosticNotice

                            title="No ICMP Replies"

                            tone="warning"

                        >

                            The destination did not reply to
                            the ICMP probes. This does not
                            necessarily mean that the host
                            is offline. ICMP traffic may
                            be filtered.

                        </DiagnosticNotice>

                    ) : result.status === "unavailable" ? (

                        <DiagnosticNotice

                            title="Measurement Unavailable"

                            tone="warning"

                        >

                            The collector could not complete
                            the measurement. Check the backend
                            and repeat the diagnostic.

                        </DiagnosticNotice>

                    ) : result.packet_loss_percent != null
                        && result.packet_loss_percent > 0 ? (

                        <DiagnosticNotice

                            title="Observed Packet Loss"

                            tone="warning"

                        >

                            Some probes were unsuccessful.
                            Repeat the test to determine
                            whether the issue persists.

                        </DiagnosticNotice>

                    ) : (

                        <DiagnosticNotice

                            title="ICMP Measurement Completed"

                            tone="success"

                        >

                            Successful echo replies were
                            collected from the selected
                            destination. These results describe
                            the current measurement only.

                        </DiagnosticNotice>
                    )}


                    {/* ==================================
                        DIAGNOSTIC METADATA
                    ================================== */}

                    <div
                        className="
                            rounded-xl border border-slate-800
                            bg-[#080e19] p-4
                        "
                    >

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

                            <div>

                                <dt className="text-slate-500">

                                    Started At

                                </dt>

                                <dd className="mt-1 text-slate-300">

                                    {formatDiagnosticTimestamp(
                                        result.timestamp,
                                    )}

                                </dd>

                            </div>

                            <div>

                                <dt className="text-slate-500">

                                    Completed At

                                </dt>

                                <dd className="mt-1 text-slate-300">

                                    {formatDiagnosticTimestamp(
                                        result.completed_at,
                                    )}

                                </dd>

                            </div>

                            <div>

                                <dt className="text-slate-500">

                                    Total Duration

                                </dt>

                                <dd className="mt-1 text-slate-300">

                                    {formatDiagnosticNumber(
                                        result.duration_ms,
                                        2,
                                        "ms",
                                    )}

                                </dd>

                            </div>

                            <div>

                                <dt className="text-slate-500">

                                    Packets Lost

                                </dt>

                                <dd className="mt-1 text-slate-300">

                                    {formatDiagnosticNumber(
                                        result.packets_lost,
                                        0,
                                    )}

                                </dd>

                            </div>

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

            <div
                className="
                    flex items-start gap-2 text-xs
                    leading-relaxed text-slate-500
                "
            >

                <Info
                    size={15}
                    className="mt-0.5 shrink-0"
                />

                <p>

                    RTT measures round-trip delay,
                    not one-way latency. Jitter represents
                    variation between adjacent successful
                    probes. Unanswered probes are not
                    treated as zero latency.

                </p>

            </div>

        </div>
    );
}
