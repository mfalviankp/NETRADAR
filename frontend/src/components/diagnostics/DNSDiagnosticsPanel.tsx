import { useState } from "react";

import {
    Activity,
    Clock,
    Database,
    Globe,
    Info,
    Search,
    Server,
} from "lucide-react";

import {
    DNS_DOMAIN_PRESETS,
    DNS_PTR_PRESETS,
    DNS_RECORD_TYPES,
    DNS_RESOLVER_PRESETS,
    runDNSDiagnostics,
} from "../../services/diagnosticsApi";

import type {
    DNSRecord,
    DNSRecordType,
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

const RECORD_DESCRIPTIONS: Record<DNSRecordType, string> = {
    A: "IPv4 address records",
    AAAA: "IPv6 address records",
    CNAME: "Canonical domain aliases",
    MX: "Mail exchange servers",
    NS: "Authoritative name servers",
    TXT: "Text and verification records",
    SOA: "Start of authority information",
    PTR: "Reverse DNS lookup",
};

const RECORD_DATA_LABELS: Record<string, string> = {
    ip_address: "IP Address",
    canonical_name: "Canonical Name",
    mail_server: "Mail Server",
    preference: "Preference",
    name_server: "Name Server",
    strings: "Text Records",
    hostname: "Hostname",
    primary_server: "Primary Server",
    administrator: "Administrator",
    serial_number: "Serial Number",
    refresh_seconds: "Refresh Interval (s)",
    retry_seconds: "Retry Interval (s)",
    expire_seconds: "Expiration (s)",
    minimum_ttl: "Minimum TTL",
    description: "Description",
};

const LOCAL_PTR_TARGETS = new Set([
    "127.0.0.1",
    "::1",
]);


// ==========================================
// DNS RECORD UTILITIES
// ==========================================

function formatRecordValue(value: unknown): string {

    if (value === null || value === undefined) {
        return "--";
    }

    if (Array.isArray(value)) {
        return value.length > 0
            ? value.map(String).join("\n")
            : "--";
    }

    if (typeof value === "object") {
        return JSON.stringify(value);
    }

    return String(value);
}


function getRecordColor(type: string): string {

    switch (type.toUpperCase()) {

        case "A":
            return "text-cyan-400 border-cyan-500/20 bg-cyan-500/10";

        case "AAAA":
            return "text-violet-400 border-violet-500/20 bg-violet-500/10";

        case "CNAME":
            return "text-blue-400 border-blue-500/20 bg-blue-500/10";

        case "MX":
            return "text-amber-400 border-amber-500/20 bg-amber-500/10";

        case "NS":
            return "text-emerald-400 border-emerald-500/20 bg-emerald-500/10";

        case "TXT":
            return "text-pink-400 border-pink-500/20 bg-pink-500/10";

        case "SOA":
            return "text-orange-400 border-orange-500/20 bg-orange-500/10";

        case "PTR":
            return "text-indigo-400 border-indigo-500/20 bg-indigo-500/10";

        default:
            return "text-slate-400 border-slate-700 bg-slate-800";
    }
}


function DNSRecordBadge({ type }: { type: string }) {

    return (
        <span
            className={`
                inline-flex rounded-lg border
                px-2.5 py-1 font-mono
                text-xs font-semibold
                ${getRecordColor(type)}
            `}
        >
            {type}
        </span>
    );
}


// ==========================================
// DNS RECORD DATA COMPONENT
// ==========================================

function DNSRecordContent({

    record,

}: {

    record: DNSRecord;

}) {

    const fields = Object.entries(record.data ?? {});

    if (fields.length === 0) {
        return (
            <span className="text-slate-500">
                No record data available
            </span>
        );
    }

    return (

        <div className="min-w-0 space-y-2">

            {fields.map(([key, value]) => (

                <div key={key}>

                    <p className="text-[10px] text-slate-500">

                        {RECORD_DATA_LABELS[key] ?? key}

                    </p>

                    <p
                        className="
                            mt-1 whitespace-pre-wrap
                            break-all font-mono
                            text-xs leading-relaxed
                            text-slate-300
                        "
                    >

                        {formatRecordValue(value)}

                    </p>

                </div>
            ))}

        </div>
    );
}


// ==========================================
// DNS DIAGNOSTICS PANEL
// ==========================================

export default function DNSDiagnosticsPanel({

    execution,
    authorized,
    backendOnline,

}: DiagnosticPanelProps) {

    const [target, setTarget] =
        useState("example.com");

    const [recordType, setRecordType] =
        useState<DNSRecordType>("A");

    const [resolver, setResolver] =
        useState("system");

    const [search, setSearch] =
        useState("");

    const [sectionFilter, setSectionFilter] =
        useState("all");


    // ======================================
    // REQUEST CONFIGURATION
    // ======================================

    const isPTR = recordType === "PTR";

    const targetOptions: readonly string[] =
        isPTR
            ? DNS_PTR_PRESETS
            : DNS_DOMAIN_PRESETS;

    const isLocalPTR =
        isPTR && LOCAL_PTR_TARGETS.has(target);

    const server =
        resolver === "system"
            ? null
            : resolver;

    const controlsDisabled =
        execution.running || !backendOnline;

    const canRun =
        authorized
        && backendOnline
        && !execution.running
        && targetOptions.includes(target)
        && !(isLocalPTR && server !== null)
        && (
            server === null
            || server === "1.1.1.1"
            || server === "8.8.8.8"
        );


    // ======================================
    // SELECT DNS RESULT
    // ======================================

    const result =
        execution.result?.type === "dns"
            ? execution.result
            : null;

    const records = result?.records ?? [];

    const sections = Array.from(
        new Set(
            records.map((record) =>
                record.section.toLowerCase(),
            ),
        ),
    ).sort();

    const normalizedSearch =
        search.trim().toLowerCase();

    const filteredRecords = records.filter((record) => {

        const sectionMatches =
            sectionFilter === "all"
            || record.section.toLowerCase() === sectionFilter;

        const searchableText = [
            record.name,
            record.type,
            record.section,
            JSON.stringify(record.data),
        ].join(" ").toLowerCase();

        return sectionMatches
            && searchableText.includes(normalizedSearch);
    });

    const recordDistribution = Object.entries(
        result?.summary.record_types ?? {},
    ).sort((a, b) => b[1] - a[1]);


    // ======================================
    // EXECUTION HANDLERS
    // ======================================

    function clearResult() {

        execution.reset();

        setSearch("");

        setSectionFilter("all");
    }


    function handleRecordTypeChange(
        nextType: DNSRecordType,
    ) {

        if (controlsDisabled) return;

        clearResult();

        if (nextType === "PTR" && recordType !== "PTR") {

            setTarget("1.1.1.1");

        } else if (
            nextType !== "PTR"
            && recordType === "PTR"
        ) {

            setTarget("example.com");
        }

        setRecordType(nextType);
    }


    function handleTargetChange(value: string) {

        if (controlsDisabled) return;

        clearResult();

        setTarget(value);

        // Local PTR queries must not be sent
        // to a custom public DNS resolver.

        if (isPTR && LOCAL_PTR_TARGETS.has(value)) {

            setResolver("system");
        }
    }


    function handleResolverChange(value: string) {

        if (controlsDisabled) return;

        if (isLocalPTR && value !== "system") return;

        clearResult();

        setResolver(value);
    }


    function handleRun() {

        if (!canRun) return;

        setSearch("");

        setSectionFilter("all");

        void execution.run((signal) =>

            runDNSDiagnostics(

                {
                    authorized,
                    target,
                    record_type: recordType,
                    server,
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


            {/* DNS QUERY CONFIGURATION */}

            <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                <div className="flex items-center gap-2">

                    <Globe size={18} className="text-blue-400"/>

                    <h4 className="text-sm font-semibold text-slate-200">
                        DNS Query Configuration
                    </h4>

                </div>

                <div className="mt-5 space-y-4">

                    <DiagnosticField
                        label="DNS Record Type"
                        htmlFor="dns-record-type"
                        description={RECORD_DESCRIPTIONS[recordType]}
                    >

                        <select
                            id="dns-record-type"
                            value={recordType}
                            disabled={controlsDisabled}
                            className={diagnosticInputClass}
                            onChange={(event) =>
                                handleRecordTypeChange(
                                    event.target.value as DNSRecordType,
                                )
                            }
                        >

                            {DNS_RECORD_TYPES.map((type) => (

                                <option key={type} value={type}>

                                    {type} — {RECORD_DESCRIPTIONS[type]}

                                </option>
                            ))}

                        </select>

                    </DiagnosticField>


                    {/* Domain or reverse lookup target */}

                    <DiagnosticField
                        label={
                            isPTR
                                ? "Reverse Lookup Address"
                                : "Domain Name"
                        }
                        htmlFor="dns-target"
                        description={
                            isPTR
                                ? "Select an authorized IP address for reverse DNS lookup."
                                : "Select a domain permitted by the backend DNS policy."
                        }
                    >

                        <select
                            id="dns-target"
                            value={target}
                            disabled={controlsDisabled}
                            className={diagnosticInputClass}
                            onChange={(event) =>
                                handleTargetChange(event.target.value)
                            }
                        >

                            {targetOptions.map((value) => (

                                <option key={value} value={value}>

                                    {value}

                                </option>
                            ))}

                        </select>

                    </DiagnosticField>


                    {/* Resolver configuration */}

                    <DiagnosticField
                        label="DNS Resolver"
                        htmlFor="dns-resolver"
                        description="Use the system resolver or a permitted public resolver."
                    >

                        <select
                            id="dns-resolver"
                            value={resolver}
                            disabled={controlsDisabled}
                            className={diagnosticInputClass}
                            onChange={(event) =>
                                handleResolverChange(event.target.value)
                            }
                        >

                            {DNS_RESOLVER_PRESETS.map((preset) => (

                                <option
                                    key={preset.value ?? "system"}
                                    value={preset.value ?? "system"}
                                    disabled={
                                        isLocalPTR
                                        && preset.value !== null
                                    }
                                >

                                    {preset.label}

                                    {preset.value
                                        ? ` — ${preset.value}`
                                        : ""}

                                </option>
                            ))}

                        </select>

                    </DiagnosticField>


                    {isLocalPTR && (

                        <DiagnosticNotice
                            title="Local Reverse Lookup Policy"
                            tone="info"
                        >

                            Custom public resolvers are disabled
                            for local reverse DNS targets.
                            The system resolver must be used.

                        </DiagnosticNotice>
                    )}


                    {/* Query preview */}

                    <div className="grid gap-3 sm:grid-cols-2">

                        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/50 p-3">

                            <p className="text-xs text-slate-500">
                                Requested Record
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-2">

                                <DNSRecordBadge type={recordType}/>

                                <span className="break-all font-mono text-xs text-slate-300">
                                    {target}
                                </span>

                            </div>

                        </div>

                        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/50 p-3">

                            <p className="text-xs text-slate-500">
                                Resolver Mode
                            </p>

                            <p className="mt-2 flex items-center gap-2 text-sm text-blue-300">

                                <Server size={16}/>

                                {server ?? "System Default"}

                            </p>

                        </div>

                    </div>


                    {/* Execution controls */}

                    <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">

                        <p className="text-xs text-slate-500">
                            DNS-only query · Hosts file disabled
                        </p>

                        <DiagnosticRunButton
                            label="Run DNS Lookup"
                            running={execution.running}
                            disabled={!canRun}
                            onRun={handleRun}
                        />

                    </div>

                    {!authorized && backendOnline && (

                        <p className="text-xs text-amber-400">

                            Confirm authorization above
                            to enable the DNS lookup.

                        </p>
                    )}

                </div>

            </div>


            {/* EMPTY RESULT STATE */}

            {!result
                && !execution.running
                && !execution.error && (

                <DiagnosticEmptyState
                    title="No DNS Results"
                    description="Select a domain, record type and resolver, then run an authorized DNS lookup."
                />
            )}


            {/* DNS DIAGNOSTIC RESULTS */}

            {result && (

                <div className="space-y-5">


                    {/* Result summary */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex flex-wrap items-center justify-between gap-3">

                            <div className="min-w-0">

                                <p className="text-xs text-slate-500">
                                    DNS Query Target
                                </p>

                                <p className="mt-1 break-all font-mono text-lg text-slate-200">
                                    {result.target}
                                </p>

                            </div>

                            <DiagnosticStatus status={result.status}/>

                        </div>

                        <p className="mt-3 text-xs leading-relaxed text-slate-400">
                            {result.message ?? "No additional information."}
                        </p>

                        {result.error && (

                            <p className="mt-2 break-words text-xs text-red-400">
                                {result.error}
                            </p>
                        )}

                        {result.error_code && (

                            <p className="mt-2 break-all font-mono text-[10px] text-slate-500">
                                Error code: {result.error_code}
                            </p>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-2">

                            <DNSRecordBadge
                                type={result.parameters.record_type}
                            />

                            <span className="text-xs text-slate-500">

                                Resolver: {result.parameters.server ?? "System Default"}

                            </span>

                        </div>

                    </div>


                    {/* DNS metric cards */}

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">

                        <DiagnosticMetric
                            label="Resolution Status"
                            value={
                                result.resolved === true
                                    ? "Resolved"
                                    : result.resolved === false
                                        ? "Not Resolved"
                                        : "Unknown"
                            }
                            tone={
                                result.resolved === true
                                    ? "green"
                                    : result.resolved === false
                                        ? "amber"
                                        : "slate"
                            }
                            description="Requested record resolution"
                            icon={<Globe size={16}/>}
                        />

                        <DiagnosticMetric
                            label="Query Duration"
                            value={formatDiagnosticNumber(
                                result.query_duration_ms,
                                2,
                                "ms",
                            )}
                            description="Resolver call duration"
                            tone="cyan"
                            icon={<Activity size={16}/>}
                        />

                        <DiagnosticMetric
                            label="Total Records"
                            value={
                                result.status === "unavailable"
                                    ? "--"
                                    : result.summary.total_records
                            }
                            description="All returned records"
                            tone="purple"
                            icon={<Database size={16}/>}
                        />

                        <DiagnosticMetric
                            label="Matching Answers"
                            value={
                                result.status === "unavailable"
                                    ? "--"
                                    : result.summary.matching_answer_records
                            }
                            description="Requested type in answer section"
                            tone="green"
                            icon={<Search size={16}/>}
                        />

                        <DiagnosticMetric
                            label="Resolver Mode"
                            value={
                                result.parameters.resolver_mode === "custom"
                                    ? "Custom"
                                    : "System"
                            }
                            description={result.parameters.server ?? "Windows DNS configuration"}
                            tone="blue"
                            icon={<Server size={16}/>}
                        />

                        <DiagnosticMetric
                            label="Total Duration"
                            value={formatDiagnosticNumber(
                                result.duration_ms,
                                2,
                                "ms",
                            )}
                            description="Including process overhead"
                            tone="amber"
                            icon={<Clock size={16}/>}
                        />

                    </div>


                    {/* DNS section distribution */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                        <h4 className="text-sm font-semibold text-slate-200">
                            DNS Response Sections
                        </h4>

                        <p className="mt-1 text-xs text-slate-500">
                            Records grouped by response section.
                        </p>

                        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">

                            {[
                                {
                                    label: "Answer",
                                    value: result.summary.answer_records,
                                    color: "text-emerald-400",
                                },
                                {
                                    label: "Authority",
                                    value: result.summary.authority_records,
                                    color: "text-blue-400",
                                },
                                {
                                    label: "Additional",
                                    value: result.summary.additional_records,
                                    color: "text-violet-400",
                                },
                            ].map((item) => (

                                <div
                                    key={item.label}
                                    className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
                                >

                                    <p className="break-words text-[10px] text-slate-500 sm:text-xs">
                                        {item.label}
                                    </p>

                                    <p className={`mt-2 text-xl font-semibold ${item.color}`}>

                                        {item.value}

                                    </p>

                                </div>
                            ))}

                        </div>

                    </div>


                    {/* DNS record type distribution */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                        <h4 className="text-sm font-semibold text-slate-200">
                            Record Type Distribution
                        </h4>

                        <p className="mt-1 text-xs text-slate-500">
                            Distribution of collected DNS record types.
                        </p>

                        {recordDistribution.length > 0 ? (

                            <div className="mt-5 space-y-4">

                                {recordDistribution.map(([type, count]) => {

                                    const total =
                                        result.summary.total_records;

                                    const percent =
                                        total > 0
                                            ? count / total * 100
                                            : 0;

                                    return (

                                        <div key={type} className="space-y-2">

                                            <div className="flex items-center justify-between gap-2">

                                                <DNSRecordBadge type={type}/>

                                                <span className="text-xs tabular-nums text-slate-400">

                                                    {count} records
                                                    {" · "}
                                                    {percent.toFixed(1)}%

                                                </span>

                                            </div>

                                            <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">

                                                <div
                                                    className="h-full rounded-full bg-blue-500"
                                                    style={{
                                                        width: `${Math.min(100, Math.max(0, percent))}%`,
                                                    }}
                                                />

                                            </div>

                                        </div>
                                    );
                                })}

                            </div>

                        ) : (

                            <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">

                                No record distribution available.

                            </p>
                        )}

                    </div>


                    {/* DNS RECORD TABLE */}

                    <div className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4 sm:p-5">

                        <div className="flex flex-wrap items-center justify-between gap-2">

                            <h4 className="text-sm font-semibold text-slate-200">

                                DNS Record Results

                            </h4>

                            <span className="text-xs text-slate-500">

                                {filteredRecords.length}/{records.length} records

                            </span>

                        </div>


                        {/* Search and section filter */}

                        <div className="mt-4 grid gap-3 sm:grid-cols-2">

                            <div className="relative min-w-0">

                                <Search
                                    size={16}
                                    className="pointer-events-none absolute left-3 top-3.5 text-slate-500"
                                />

                                <input
                                    type="search"
                                    aria-label="Search DNS records"
                                    placeholder="Search DNS records..."
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    className={`${diagnosticInputClass} pl-10`}
                                />

                            </div>

                            <select
                                aria-label="Filter DNS section"
                                value={sectionFilter}
                                onChange={(event) =>
                                    setSectionFilter(event.target.value)
                                }
                                className={diagnosticInputClass}
                            >

                                <option value="all">
                                    All Sections
                                </option>

                                {sections.map((section) => (

                                    <option key={section} value={section}>

                                        {section.charAt(0).toUpperCase()
                                            + section.slice(1)}

                                    </option>
                                ))}

                            </select>

                        </div>


                        {/* Record table */}

                        {filteredRecords.length > 0 ? (

                            <div className="mt-4 overflow-x-auto">

                                <table className="w-full min-w-[720px] table-fixed text-left text-xs">

                                    <thead className="border-b border-slate-800 text-slate-500">

                                        <tr>

                                            <th className="w-[22%] px-3 py-3 font-medium">
                                                Name
                                            </th>

                                            <th className="w-[11%] px-3 py-3 font-medium">
                                                Type
                                            </th>

                                            <th className="w-[38%] px-3 py-3 font-medium">
                                                Record Data
                                            </th>

                                            <th className="w-[14%] px-3 py-3 font-medium">
                                                TTL
                                            </th>

                                            <th className="w-[15%] px-3 py-3 font-medium">
                                                Section
                                            </th>

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {filteredRecords.map((record, index) => (

                                            <tr
                                                key={`${record.name}-${record.type}-${record.section}-${index}`}
                                                className="border-b border-slate-800/70 align-top hover:bg-slate-900/50"
                                            >

                                                <td className="break-all px-3 py-4 font-mono text-slate-300">

                                                    {record.name || "--"}

                                                </td>

                                                <td className="px-3 py-4">

                                                    <DNSRecordBadge type={record.type}/>

                                                </td>

                                                <td className="px-3 py-4">

                                                    <DNSRecordContent record={record}/>

                                                </td>

                                                <td className="px-3 py-4">

                                                    <span className="font-mono text-cyan-400">

                                                        {formatDiagnosticNumber(
                                                            record.ttl_seconds,
                                                            0,
                                                            "s",
                                                        )}

                                                    </span>

                                                </td>

                                                <td className="px-3 py-4 capitalize text-slate-400">

                                                    {record.section || "--"}

                                                </td>

                                            </tr>
                                        ))}

                                    </tbody>

                                </table>

                            </div>

                        ) : (

                            <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-8 text-center">

                                <Search
                                    size={24}
                                    className="mx-auto text-slate-600"
                                />

                                <p className="mt-3 text-sm text-slate-400">

                                    {records.length > 0
                                        ? "No matching records"
                                        : "No DNS records collected"}

                                </p>

                                <p className="mt-1 text-xs text-slate-500">

                                    {records.length > 0
                                        ? "Adjust the search or section filter."
                                        : "Check the diagnostic status for more information."}

                                </p>

                            </div>
                        )}

                    </div>


                    {/* DIAGNOSTIC INTERPRETATION */}

                    {result.status === "success" ? (

                        <DiagnosticNotice
                            title="DNS Resolution Successful"
                            tone="success"
                        >

                            Matching answer records were returned
                            by the selected resolver. Successful
                            DNS resolution does not guarantee that
                            an application or website is reachable.

                        </DiagnosticNotice>

                    ) : result.status === "nxdomain" ? (

                        <DiagnosticNotice
                            title="Domain Name Not Found"
                            tone="warning"
                        >

                            The resolver reported that the queried
                            DNS name does not exist. Check the
                            domain spelling and resolver response.

                        </DiagnosticNotice>

                    ) : result.status === "no_records" ? (

                        <DiagnosticNotice
                            title="Requested Record Not Found"
                            tone="info"
                        >

                            No matching answer records were returned.
                            The requested record type may not exist
                            even when the domain itself is valid.

                        </DiagnosticNotice>

                    ) : result.status === "timeout" ? (

                        <DiagnosticNotice
                            title="DNS Query Timeout"
                            tone="warning"
                        >

                            The DNS query or collector exceeded
                            its time limit. Check connectivity and
                            resolver availability, then repeat
                            the lookup manually.

                        </DiagnosticNotice>

                    ) : result.status === "servfail" ? (

                        <DiagnosticNotice
                            title="DNS Server Failure"
                            tone="warning"
                        >

                            The resolver reported a server failure.
                            Compare the result with another
                            authorized DNS resolver.

                        </DiagnosticNotice>

                    ) : result.status === "refused" ? (

                        <DiagnosticNotice
                            title="DNS Query Refused"
                            tone="warning"
                        >

                            The resolver refused the requested query.
                            Check the resolver access policy.

                        </DiagnosticNotice>

                    ) : (

                        <DiagnosticNotice
                            title="DNS Measurement Unavailable or Failed"
                            tone="warning"
                        >

                            A reliable DNS answer could not be
                            obtained. Inspect the collector status,
                            error information and local configuration.

                        </DiagnosticNotice>
                    )}


                    {/* DIAGNOSTIC METADATA */}

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex items-center gap-2">

                            <Clock size={16} className="text-slate-400"/>

                            <h4 className="text-sm font-semibold text-slate-300">
                                Diagnostic Metadata
                            </h4>

                        </div>

                        <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2">

                            {[
                                {
                                    label: "Query Name",
                                    value: result.query_name ?? "--",
                                },
                                {
                                    label: "Record Type",
                                    value: result.parameters.record_type,
                                },
                                {
                                    label: "DNS Server",
                                    value: result.parameters.server ?? "System Default",
                                },
                                {
                                    label: "Process Time Limit",
                                    value: `${result.parameters.process_timeout_seconds} s`,
                                },
                                {
                                    label: "DNS Only",
                                    value: result.parameters.dns_only ? "Enabled" : "Disabled",
                                },
                                {
                                    label: "Hosts File",
                                    value: result.parameters.use_hosts_file ? "Enabled" : "Disabled",
                                },
                                {
                                    label: "Started At",
                                    value: formatDiagnosticTimestamp(result.timestamp),
                                },
                                {
                                    label: "Completed At",
                                    value: formatDiagnosticTimestamp(result.completed_at),
                                },
                            ].map((item) => (

                                <div key={item.label} className="min-w-0">

                                    <dt className="text-slate-500">
                                        {item.label}
                                    </dt>

                                    <dd className="mt-1 break-words text-slate-300">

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


            {/* TECHNICAL FOOTNOTE */}

            <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">

                <Info
                    size={15}
                    className="mt-0.5 shrink-0"
                />

                <p>

                    DNS query duration may include resolver
                    processing and cached responses.
                    TTL describes record cache lifetime,
                    not network latency. DNS resolution
                    alone does not establish application
                    connectivity.

                </p>

            </div>

        </div>
    );
}
