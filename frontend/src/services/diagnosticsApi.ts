import axios from "axios";


// ==========================================
// COMMON DIAGNOSTIC TYPES
// ==========================================

export type DiagnosticType =
    | "ping"
    | "traceroute"
    | "dns"
    | "tcp"
    | "health_assessment";


export type HealthStatus =
    | "healthy"
    | "warning"
    | "critical"
    | "unknown";


export type CheckStatus =
    | "pass"
    | "warning"
    | "fail"
    | "unknown";


// ==========================================
// COMMON RESPONSE INTERFACE
// ==========================================

export interface DiagnosticResponse {

    diagnostic_id: string;

    type: DiagnosticType;

    status: string;

    message: string | null;

    duration_ms: number | null;

    timestamp: string;

    completed_at: string | null;
}


// ==========================================
// COMMON REQUEST INTERFACE
// ==========================================

export interface DiagnosticRequest {

    authorized: boolean;
}


// ==========================================
// PING DIAGNOSTICS
// ==========================================

export type PingStatus =
    | "success"
    | "no_reply"
    | "unavailable";


export interface PingDiagnosticRequest
    extends DiagnosticRequest {

    target: string;

    count: number;

    timeout_ms: number;
}


export interface PingSample {

    sequence: number;

    status: string;

    rtt_ms: number | null;
}


export interface PingDiagnosticResponse
    extends DiagnosticResponse {

    type: "ping";

    protocol: "ICMP";

    ip_version: 4;

    status: PingStatus;

    error: string | null;

    target: string;

    reachable: boolean | null;

    parameters: {
        count: number;
        timeout_ms: number;
    };

    latency_ms: number | null;

    min_latency_ms: number | null;

    max_latency_ms: number | null;

    jitter_ms: number | null;

    packet_loss_percent: number | null;

    packets_sent: number | null;

    packets_received: number | null;

    packets_lost: number | null;

    samples: PingSample[];
}


// ==========================================
// TRACEROUTE DIAGNOSTICS
// ==========================================

export type TracerouteStatus =
    | "success"
    | "partial"
    | "no_reply"
    | "unavailable";


export type TracerouteHopStatus =
    | "responded"
    | "partial"
    | "no_reply"
    | "destination";


export interface TracerouteDiagnosticRequest
    extends DiagnosticRequest {

    target: string;

    max_hops: number;

    timeout_ms: number;
}


export interface TracerouteProbe {

    sequence: number;

    status:
        | "reply"
        | "no_reply"
        | "unknown";

    rtt_ms: number | null;

    upper_bound_ms: number | null;

    display: string;
}


export interface TracerouteHop {

    hop: number;

    ip_address: string | null;

    status: TracerouteHopStatus;

    is_destination: boolean;

    probes_sent: number;

    probes_received: number;

    probes_unanswered: number;

    average_rtt_ms: number | null;

    min_rtt_ms: number | null;

    max_rtt_ms: number | null;

    has_bounded_rtt: boolean;

    probes: TracerouteProbe[];
}


export interface TracerouteSummary {

    total_hops: number;

    responded_hops: number;

    unanswered_hops: number;

    partial_hops: number;

    destination_hop: number | null;

    destination_rtt_ms: number | null;
}


export interface TracerouteDiagnosticResponse
    extends DiagnosticResponse {

    type: "traceroute";

    protocol: "ICMP";

    ip_version: 4;

    status: TracerouteStatus;

    error: string | null;

    target: string;

    destination_reached: boolean | null;

    parameters: {
        max_hops: number;
        timeout_ms: number;
        probes_per_hop: number;
        resolve_hostnames: boolean;
    };

    summary: TracerouteSummary;

    hops: TracerouteHop[];
}


// ==========================================
// DNS DIAGNOSTICS
// ==========================================

export type DNSRecordType =
    | "A"
    | "AAAA"
    | "CNAME"
    | "MX"
    | "NS"
    | "TXT"
    | "SOA"
    | "PTR";


export type DNSStatus =
    | "success"
    | "no_records"
    | "nxdomain"
    | "servfail"
    | "refused"
    | "timeout"
    | "failed"
    | "unavailable";


export interface DNSDiagnosticRequest
    extends DiagnosticRequest {

    target: string;

    record_type: DNSRecordType;

    server: string | null;
}


export interface DNSRecordData {

    ip_address?: string;

    canonical_name?: string;

    mail_server?: string;

    preference?: number | null;

    name_server?: string;

    strings?: string[];

    hostname?: string;

    primary_server?: string;

    administrator?: string;

    serial_number?: number | null;

    refresh_seconds?: number | null;

    retry_seconds?: number | null;

    expire_seconds?: number | null;

    minimum_ttl?: number | null;

    description?: string;
}


export interface DNSRecord {

    name: string;

    type: string;

    ttl_seconds: number | null;

    section: string;

    data: DNSRecordData;
}


export interface DNSSummary {

    total_records: number;

    answer_records: number;

    authority_records: number;

    additional_records: number;

    matching_answer_records: number;

    record_types: Record<string, number>;
}


export interface DNSDiagnosticResponse
    extends DiagnosticResponse {

    type: "dns";

    protocol: "DNS";

    status: DNSStatus;

    error: string | null;

    error_code: string | null;

    target: string;

    query_name: string | null;

    resolved: boolean | null;

    parameters: {
        record_type: DNSRecordType;
        server: string | null;
        resolver_mode: "system" | "custom";
        dns_only: boolean;
        use_hosts_file: boolean;
        process_timeout_seconds: number;
    };

    summary: DNSSummary;

    records: DNSRecord[];

    query_duration_ms: number | null;
}


// ==========================================
// TCP DIAGNOSTICS
// ==========================================

export type TCPStatus =
    | "success"
    | "refused"
    | "timeout"
    | "unreachable"
    | "blocked"
    | "reset"
    | "failed"
    | "unavailable";


export interface TCPDiagnosticRequest
    extends DiagnosticRequest {

    target: string;

    port: number;

    timeout_ms: number;
}


export interface TCPEndpoint {

    ip_address: string | null;

    port: number | null;
}


export interface TCPDiagnosticResponse
    extends DiagnosticResponse {

    type: "tcp";

    protocol: "TCP";

    ip_version: 4;

    status: TCPStatus;

    error: string | null;

    error_code: number | null;

    target: string;

    port: number;

    service_hint: string | null;

    connected: boolean | null;

    parameters: {
        timeout_ms: number;
        attempts: number;
    };

    local_endpoint: TCPEndpoint;

    remote_endpoint: TCPEndpoint;

    connection_time_ms: number | null;

    attempt_duration_ms: number | null;
}


// ==========================================
// NETWORK HEALTH ASSESSMENT
// ==========================================

export interface HealthAssessmentRequest
    extends DiagnosticRequest {}


export interface HealthNetwork {

    status:
        | "success"
        | "unavailable";

    interface: string | null;

    gateway: string | null;

    message: string;
}


export interface HealthThresholds {

    gateway_latency_ms: number;

    internet_latency_ms: number;

    jitter_ms: number;

    dns_duration_ms: number;

    tcp_duration_ms: number;

    packet_loss_percent: number;
}


export interface HealthSummary {

    total_checks: number;

    passed: number;

    warnings: number;

    failed: number;

    unknown: number;
}


export interface HealthCheck {

    name: string;

    status: CheckStatus;

    message: string;

    recommendation: string | null;

    evidence: Record<string, unknown>;
}


export interface HealthFinding {

    severity:
        | "warning"
        | "fail"
        | "unknown"
        | "critical";

    category: string;

    message: string;

    recommendation: string | null;
}


export interface HealthAssessmentResponse
    extends DiagnosticResponse {

    type: "health_assessment";

    method: "rule_based";

    status: "completed";

    health_status: HealthStatus;

    network: HealthNetwork;

    thresholds: HealthThresholds;

    summary: HealthSummary;

    checks: HealthCheck[];

    findings: HealthFinding[];

    diagnostics: {

        loopback: PingDiagnosticResponse;

        gateway: PingDiagnosticResponse | null;

        internet: PingDiagnosticResponse;

        dns: DNSDiagnosticResponse;

        tcp: TCPDiagnosticResponse;
    };
}


// ==========================================
// COMBINED DIAGNOSTIC TYPES
// ==========================================

export type AnyDiagnosticResponse =
    | PingDiagnosticResponse
    | TracerouteDiagnosticResponse
    | DNSDiagnosticResponse
    | TCPDiagnosticResponse
    | HealthAssessmentResponse;


// ==========================================
// DIAGNOSTIC TARGET PRESETS
// ==========================================

export const ICMP_TARGET_PRESETS = [

    {
        label: "Local Loopback",
        value: "127.0.0.1",
        description: "Local network stack",
    },

    {
        label: "Cloudflare DNS",
        value: "1.1.1.1",
        description: "Public connectivity target",
    },

    {
        label: "Google DNS",
        value: "8.8.8.8",
        description: "Public connectivity target",
    },

] as const;


export const DNS_DOMAIN_PRESETS = [

    "example.com",

    "www.example.com",

    "google.com",

    "www.google.com",

    "gmail.com",

    "netradar-test.invalid",

] as const;


export const DNS_PTR_PRESETS = [

    "127.0.0.1",

    "::1",

    "1.1.1.1",

    "8.8.8.8",

] as const;


export const DNS_RECORD_TYPES:
    readonly DNSRecordType[] = [

        "A",

        "AAAA",

        "CNAME",

        "MX",

        "NS",

        "TXT",

        "SOA",

        "PTR",
    ];


export const DNS_RESOLVER_PRESETS = [

    {
        label: "System Default",
        value: null,
    },

    {
        label: "Cloudflare DNS",
        value: "1.1.1.1",
    },

    {
        label: "Google DNS",
        value: "8.8.8.8",
    },

] as const;


export const TCP_TARGET_PRESETS = [

    {
        label: "NETRADAR Backend",
        target: "127.0.0.1",
        port: 8000,
        description: "Local FastAPI server",
    },

    {
        label: "NETRADAR Frontend",
        target: "127.0.0.1",
        port: 5173,
        description: "Local Vite server",
    },

    {
        label: "External TCP Connectivity",
        target: "1.1.1.1",
        port: 443,
        description: "Public TCP test endpoint",
    },

] as const;


// ==========================================
// DIAGNOSTIC TIMEOUT CONFIGURATION
// ==========================================

export const DIAGNOSTIC_TIMEOUTS = {

    ping: 90000,

    traceroute: 120000,

    dns: 40000,

    tcp: 15000,

    health_assessment: 180000,

} as const;


// ==========================================
// AXIOS CLIENT
// ==========================================

const diagnosticsApi = axios.create({

    baseURL: "http://127.0.0.1:8000",

    timeout: 60000,

    headers: {

        "Content-Type": "application/json",

        "X-NETRADAR-Diagnostics": "1",
    },
});


// ==========================================
// ERROR TYPES
// ==========================================

export type DiagnosticErrorKind =
    | "authorization"
    | "validation"
    | "busy"
    | "server"
    | "timeout"
    | "network"
    | "cancelled"
    | "unknown";


export class DiagnosticApiError extends Error {

    readonly kind: DiagnosticErrorKind;

    readonly statusCode: number | null;

    readonly retryAfterSeconds: number | null;

    constructor(
        message: string,
        kind: DiagnosticErrorKind,
        statusCode: number | null = null,
        retryAfterSeconds: number | null = null,
    ) {

        super(message);

        this.name = "DiagnosticApiError";

        this.kind = kind;

        this.statusCode = statusCode;

        this.retryAfterSeconds =
            retryAfterSeconds;
    }
}


// ==========================================
// FASTAPI VALIDATION ERROR TYPES
// ==========================================

interface ValidationErrorItem {

    loc?: Array<string | number>;

    msg?: string;

    type?: string;
}


interface ApiErrorResponse {

    detail?: string | ValidationErrorItem[];
}


// ==========================================
// ERROR MESSAGE EXTRACTION
// ==========================================

function extractErrorMessage(
    data: ApiErrorResponse | undefined,
    fallback: string,
): string {

    const detail = data?.detail;

    if (
        typeof detail === "string"
        && detail.trim()
    ) {

        return detail;
    }

    if (Array.isArray(detail)) {

        const messages = detail.map((item) => {

            const field = Array.isArray(item.loc)

                ? item.loc
                    .filter(
                        (part) => part !== "body"
                    )
                    .join(".")

                : "";

            const message =
                item.msg || "Invalid value";

            return field

                ? `${field}: ${message}`

                : message;
        });

        if (messages.length > 0) {

            return messages.join("; ");
        }
    }

    return fallback;
}


// ==========================================
// CENTRALIZED ERROR HANDLING
// ==========================================

function normalizeDiagnosticError(
    error: unknown,
): DiagnosticApiError {

    if (error instanceof DiagnosticApiError) {

        return error;
    }

    if (axios.isCancel(error)) {

        return new DiagnosticApiError(

            "The frontend stopped waiting for "
            + "the diagnostic response. "
            + "The backend operation may still be running.",

            "cancelled",
        );
    }

    if (
        axios.isAxiosError<ApiErrorResponse>(error)
    ) {

        const status =
            error.response?.status ?? null;

        const data = error.response?.data;


        // Request cancelled.

        if (error.code === "ERR_CANCELED") {

            return new DiagnosticApiError(

                "The diagnostic request was cancelled.",

                "cancelled",
            );
        }


        // Client-side timeout.

        if (
            error.code === "ECONNABORTED"
            || error.code === "ETIMEDOUT"
        ) {

            return new DiagnosticApiError(

                "The diagnostic request exceeded "
                + "the frontend waiting time. "
                + "The backend may still be processing it.",

                "timeout",
            );
        }


        // Access or target denied.

        if (status === 401 || status === 403) {

            return new DiagnosticApiError(

                extractErrorMessage(
                    data,
                    "Diagnostic access or target was denied.",
                ),

                "authorization",

                status,
            );
        }


        // Request validation error.

        if (status === 400 || status === 422) {

            return new DiagnosticApiError(

                extractErrorMessage(
                    data,
                    "Invalid diagnostic parameters.",
                ),

                "validation",

                status,
            );
        }


        // Concurrency limit.

        if (status === 429) {

            const retryHeader =
                error.response?.headers[
                    "retry-after"
                ];

            const retryAfter =
                retryHeader == null
                    ? NaN
                    : Number(retryHeader);

            return new DiagnosticApiError(

                extractErrorMessage(
                    data,
                    "Another diagnostic operation "
                    + "is currently running.",
                ),

                "busy",

                status,

                Number.isFinite(retryAfter)
                    && retryAfter >= 0

                    ? retryAfter

                    : null,
            );
        }


        // Backend execution error.

        if (status !== null && status >= 500) {

            return new DiagnosticApiError(

                extractErrorMessage(
                    data,
                    "The diagnostics backend "
                    + "encountered an internal error.",
                ),

                "server",

                status,
            );
        }


        // No HTTP response received.

        if (!error.response) {

            return new DiagnosticApiError(

                "Unable to contact the NETRADAR backend. "
                + "Check the local server and API configuration.",

                "network",
            );
        }


        return new DiagnosticApiError(

            extractErrorMessage(
                data,
                "The diagnostic request failed.",
            ),

            "unknown",

            status,
        );
    }

    return new DiagnosticApiError(

        "An unexpected diagnostic error occurred.",

        "unknown",
    );
}


// ==========================================
// GENERIC DIAGNOSTIC REQUEST
// ==========================================

async function postDiagnostic<
    TResponse extends DiagnosticResponse
>(

    endpoint: string,

    payload: DiagnosticRequest,

    expectedType: DiagnosticType,

    timeout: number,

    signal?: AbortSignal,

): Promise<TResponse> {

    // Frontend confirmation guard.
    // The backend still validates authorization.

    if (payload.authorized !== true) {

        throw new DiagnosticApiError(

            "Confirm that you have permission "
            + "to run this diagnostic.",

            "authorization",
        );
    }

    try {

        const response =
            await diagnosticsApi.post<TResponse>(

                `/api/diagnostics/${endpoint}`,

                payload,

                {
                    timeout,

                    signal,
                },
            );

        const data = response.data;

        // Basic response-envelope validation.

        if (
            !data
            || typeof data !== "object"
            || data.type !== expectedType
            || typeof data.diagnostic_id !== "string"
            || typeof data.status !== "string"
        ) {

            throw new DiagnosticApiError(

                "The backend returned an invalid "
                + "diagnostic response.",

                "server",

                response.status,
            );
        }

        return data;

    } catch (error: unknown) {

        throw normalizeDiagnosticError(error);
    }
}


// ==========================================
// PING API
// ==========================================

export function runPingDiagnostics(

    payload: PingDiagnosticRequest,

    signal?: AbortSignal,

): Promise<PingDiagnosticResponse> {

    return postDiagnostic<PingDiagnosticResponse>(

        "ping",

        payload,

        "ping",

        DIAGNOSTIC_TIMEOUTS.ping,

        signal,
    );
}


// ==========================================
// TRACEROUTE API
// ==========================================

export function runTracerouteDiagnostics(

    payload: TracerouteDiagnosticRequest,

    signal?: AbortSignal,

): Promise<TracerouteDiagnosticResponse> {

    return postDiagnostic<TracerouteDiagnosticResponse>(

        "traceroute",

        payload,

        "traceroute",

        DIAGNOSTIC_TIMEOUTS.traceroute,

        signal,
    );
}


// ==========================================
// DNS API
// ==========================================

export function runDNSDiagnostics(

    payload: DNSDiagnosticRequest,

    signal?: AbortSignal,

): Promise<DNSDiagnosticResponse> {

    return postDiagnostic<DNSDiagnosticResponse>(

        "dns",

        payload,

        "dns",

        DIAGNOSTIC_TIMEOUTS.dns,

        signal,
    );
}


// ==========================================
// TCP API
// ==========================================

export function runTCPDiagnostics(

    payload: TCPDiagnosticRequest,

    signal?: AbortSignal,

): Promise<TCPDiagnosticResponse> {

    return postDiagnostic<TCPDiagnosticResponse>(

        "tcp",

        payload,

        "tcp",

        DIAGNOSTIC_TIMEOUTS.tcp,

        signal,
    );
}


// ==========================================
// NETWORK HEALTH ASSESSMENT API
// ==========================================

export function runHealthAssessment(

    payload: HealthAssessmentRequest,

    signal?: AbortSignal,

): Promise<HealthAssessmentResponse> {

    return postDiagnostic<HealthAssessmentResponse>(

        "health-assessment",

        payload,

        "health_assessment",

        DIAGNOSTIC_TIMEOUTS.health_assessment,

        signal,
    );
}