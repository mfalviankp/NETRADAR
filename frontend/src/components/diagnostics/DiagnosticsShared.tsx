import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Info,
    Loader2,
    Play,
    XCircle,
} from "lucide-react";

import type {
    ReactNode,
} from "react";

import type {
    DiagnosticApiError,
    DiagnosticErrorKind,
} from "../../services/diagnosticsApi";

import type {
    DiagnosticExecution,
} from "../../hooks/useDiagnostic";


// ==========================================
// SHARED PANEL PROPERTIES
// ==========================================

export interface DiagnosticPanelProps {

    execution: DiagnosticExecution;

    authorized: boolean;

    backendOnline: boolean;

    gateway: string | null;
}


// ==========================================
// SHARED UI TYPES
// ==========================================

export type DiagnosticTone =
    | "cyan"
    | "green"
    | "amber"
    | "red"
    | "blue"
    | "purple"
    | "slate";


const toneClasses: Record<
    DiagnosticTone,
    string
> = {

    cyan: "text-cyan-400",

    green: "text-emerald-400",

    amber: "text-amber-400",

    red: "text-red-400",

    blue: "text-blue-400",

    purple: "text-violet-400",

    slate: "text-slate-300",
};


const badgeClasses: Record<
    DiagnosticTone,
    string
> = {

    cyan:
        "border-cyan-500/30 bg-cyan-500/10 text-cyan-400",

    green:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",

    amber:
        "border-amber-500/30 bg-amber-500/10 text-amber-400",

    red:
        "border-red-500/30 bg-red-500/10 text-red-400",

    blue:
        "border-blue-500/30 bg-blue-500/10 text-blue-400",

    purple:
        "border-violet-500/30 bg-violet-500/10 text-violet-400",

    slate:
        "border-slate-700 bg-slate-800 text-slate-300",
};


// ==========================================
// SHARED FORM STYLES
// ==========================================

export const diagnosticInputClass =

    "w-full rounded-xl border border-slate-700 "
    + "bg-[#080e19] px-4 py-3 "
    + "text-sm text-slate-200 outline-none "
    + "transition-colors "
    + "focus:border-cyan-500 "
    + "focus:ring-2 focus:ring-cyan-500/20 "
    + "disabled:cursor-not-allowed "
    + "disabled:opacity-50";


// ==========================================
// NUMBER FORMATTER
// ==========================================

export function formatDiagnosticNumber(

    value: number | null | undefined,

    digits = 2,

    unit = "",

): string {

    if (
        typeof value !== "number"
        || !Number.isFinite(value)
    ) {

        return "--";
    }

    const formatted = value.toLocaleString(
        "en-US",
        {
            minimumFractionDigits: 0,
            maximumFractionDigits: digits,
        },
    );

    return unit

        ? `${formatted} ${unit}`

        : formatted;
}


// ==========================================
// TIMESTAMP FORMATTER
// ==========================================

export function formatDiagnosticTimestamp(

    value: string | null | undefined,

): string {

    if (!value) {

        return "--";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {

        return "--";
    }

    return date.toLocaleString("id-ID");
}


// ==========================================
// DIAGNOSTIC METRIC CARD
// ==========================================

interface DiagnosticMetricProps {

    label: string;

    value: ReactNode;

    description?: string;

    tone?: DiagnosticTone;

    icon?: ReactNode;
}


export function DiagnosticMetric({

    label,

    value,

    description,

    tone = "cyan",

    icon,

}: DiagnosticMetricProps) {

    return (

        <div
            className="
                min-w-0 rounded-xl border
                border-slate-800 bg-[#080e19] p-4
            "
        >

            <div className="flex items-center gap-2">

                {icon && (

                    <span className={toneClasses[tone]}>
                        {icon}
                    </span>
                )}

                <p className="text-xs text-slate-400">
                    {label}
                </p>

            </div>

            <div
                className={`
                    mt-3 break-words text-xl
                    font-semibold tabular-nums
                    sm:text-2xl
                    ${toneClasses[tone]}
                `}
            >

                {value}

            </div>

            {description && (

                <p
                    className="
                        mt-2 text-xs leading-relaxed
                        text-slate-500
                    "
                >
                    {description}
                </p>
            )}

        </div>
    );
}


// ==========================================
// STATUS BADGE
// ==========================================

export function getStatusTone(

    status: string,

): DiagnosticTone {

    switch (status.toLowerCase()) {

        case "success":
        case "healthy":
        case "pass":
        case "destination":
        case "responded":
            return "green";

        case "warning":
        case "partial":
        case "no_reply":
        case "no_records":
        case "timeout":
        case "cancelled":
            return "amber";

        case "critical":
        case "fail":
        case "failed":
        case "refused":
        case "blocked":
        case "unreachable":
        case "reset":
        case "nxdomain":
        case "servfail":
            return "red";

        case "completed":
            return "blue";

        default:
            return "slate";
    }
}


interface DiagnosticStatusProps {

    status: string;

    label?: string;
}


export function DiagnosticStatus({

    status,

    label,

}: DiagnosticStatusProps) {

    const tone = getStatusTone(status);

    return (

        <span
            className={`
                inline-flex w-fit items-center
                gap-1.5 rounded-full border
                px-2.5 py-1 text-xs font-medium
                capitalize
                ${badgeClasses[tone]}
            `}
        >

            <span
                className="
                    h-1.5 w-1.5 shrink-0
                    rounded-full bg-current
                "
            />

            {label ?? status.replaceAll("_", " ")}

        </span>
    );
}


// ==========================================
// SHARED FIELD WRAPPER
// ==========================================

interface DiagnosticFieldProps {

    label: string;

    htmlFor?: string;

    description?: string;

    children: ReactNode;
}


export function DiagnosticField({

    label,

    htmlFor,

    description,

    children,

}: DiagnosticFieldProps) {

    return (

        <div className="min-w-0 space-y-2">

            <label
                htmlFor={htmlFor}
                className="
                    block text-sm font-medium
                    text-slate-300
                "
            >
                {label}
            </label>

            {children}

            {description && (

                <p
                    className="
                        text-xs leading-relaxed
                        text-slate-500
                    "
                >
                    {description}
                </p>
            )}

        </div>
    );
}


// ==========================================
// INFORMATION NOTICE
// ==========================================

interface DiagnosticNoticeProps {

    title: string;

    children: ReactNode;

    tone?: "info" | "warning" | "success";
}


export function DiagnosticNotice({

    title,

    children,

    tone = "info",

}: DiagnosticNoticeProps) {

    const styles = {

        info:
            "border-blue-500/20 bg-blue-500/5 text-blue-400",

        warning:
            "border-amber-500/20 bg-amber-500/5 text-amber-400",

        success:
            "border-emerald-500/20 bg-emerald-500/5 text-emerald-400",
    };

    const Icon =

        tone === "warning"

            ? AlertTriangle

            : tone === "success"

                ? CheckCircle2

                : Info;

    return (

        <div
            className={`
                flex items-start gap-3
                rounded-xl border p-4
                ${styles[tone]}
            `}
        >

            <Icon
                size={19}
                className="mt-0.5 shrink-0"
            />

            <div className="min-w-0 space-y-1">

                <p className="text-sm font-medium">
                    {title}
                </p>

                <div
                    className="
                        break-words text-xs
                        leading-relaxed text-slate-400
                    "
                >
                    {children}
                </div>

            </div>

        </div>
    );
}


// ==========================================
// DIAGNOSTIC ERROR LABELS
// ==========================================

const errorTitles: Record<
    DiagnosticErrorKind,
    string
> = {

    authorization: "Diagnostic Access Denied",

    validation: "Invalid Diagnostic Parameters",

    busy: "Diagnostics Busy",

    server: "Backend Execution Error",

    timeout: "Request Timed Out",

    network: "Backend Connection Error",

    cancelled: "Request Cancelled",

    unknown: "Diagnostic Error",
};


// ==========================================
// SHARED ERROR PANEL
// ==========================================

interface DiagnosticErrorNoticeProps {

    error: DiagnosticApiError;
}


export function DiagnosticErrorNotice({

    error,

}: DiagnosticErrorNoticeProps) {

    const isWarning =

        error.kind === "busy"

        || error.kind === "cancelled"

        || error.kind === "timeout";

    const style = isWarning

        ? "border-amber-500/30 bg-amber-500/5 text-amber-400"

        : "border-red-500/30 bg-red-500/5 text-red-400";

    const Icon =

        error.kind === "busy"

            ? Clock

            : isWarning

                ? AlertTriangle

                : XCircle;

    return (

        <div
            role="alert"
            className={`
                rounded-xl border p-4
                ${style}
            `}
        >

            <div className="flex items-start gap-3">

                <Icon
                    size={20}
                    className="mt-0.5 shrink-0"
                />

                <div className="min-w-0 flex-1">

                    <div
                        className="
                            flex flex-wrap
                            items-center gap-2
                        "
                    >

                        <p className="text-sm font-semibold">

                            {errorTitles[error.kind]}

                        </p>

                        {error.statusCode !== null && (

                            <span
                                className="
                                    rounded border
                                    border-current px-2
                                    py-0.5 text-[10px]
                                "
                            >
                                HTTP {error.statusCode}
                            </span>
                        )}

                    </div>

                    <p
                        className="
                            mt-2 break-words text-xs
                            leading-relaxed text-slate-400
                        "
                    >
                        {error.message}
                    </p>

                    {error.kind === "busy" && (

                        <p
                            className="
                                mt-2 text-xs text-slate-400
                            "
                        >
                            Retry manually after the
                            active backend operation
                            has finished.
                        </p>
                    )}

                </div>

            </div>

        </div>
    );
}


// ==========================================
// RUN DIAGNOSTICS BUTTON
// ==========================================

interface DiagnosticRunButtonProps {

    label: string;

    running: boolean;

    disabled?: boolean;

    onRun: () => void;
}


export function DiagnosticRunButton({

    label,

    running,

    disabled = false,

    onRun,

}: DiagnosticRunButtonProps) {

    return (

        <button

            type="button"

            onClick={onRun}

            disabled={disabled || running}

            className="
                flex w-full items-center
                justify-center gap-2 rounded-xl
                bg-cyan-500 px-5 py-3
                text-sm font-semibold text-slate-950
                transition-colors
                hover:bg-cyan-400
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-cyan-400
                disabled:cursor-not-allowed
                disabled:bg-slate-800
                disabled:text-slate-500
                sm:w-auto
            "

        >

            {running ? (

                <Loader2
                    size={17}
                    className="animate-spin"
                />

            ) : (

                <Play size={17}/>

            )}

            {running ? "Running Diagnostics..." : label}

        </button>
    );
}


// ==========================================
// EMPTY RESULT STATE
// ==========================================

interface DiagnosticEmptyStateProps {

    title?: string;

    description?: string;
}


export function DiagnosticEmptyState({

    title = "No Diagnostic Results",

    description = (
        "Run an authorized diagnostic "
        + "to view the measurement results."
    ),

}: DiagnosticEmptyStateProps) {

    return (

        <div
            className="
                flex min-h-52 flex-col items-center
                justify-center rounded-xl border
                border-dashed border-slate-700
                bg-[#080e19] px-5 py-10 text-center
            "
        >

            <div
                className="
                    rounded-2xl border border-slate-800
                    bg-slate-900 p-4 text-slate-500
                "
            >

                <Activity size={28}/>

            </div>

            <p
                className="
                    mt-4 text-sm font-semibold
                    text-slate-300
                "
            >
                {title}
            </p>

            <p
                className="
                    mt-2 max-w-sm text-xs
                    leading-relaxed text-slate-500
                "
            >
                {description}
            </p>

        </div>
    );
}
