import json
import time
import uuid

from datetime import datetime, timezone

from app.collectors.network_collector import (
    get_network_configuration,
)

from app.diagnostics.ping_diagnostics import (
    run_ping_diagnostics,
    validate_target,
)

from app.diagnostics.dns_diagnostics import (
    run_dns_diagnostics,
)

from app.diagnostics.tcp_diagnostics import (
    run_tcp_diagnostics,
)


# ==========================================
# CONFIGURATION
# ==========================================

LOOPBACK_TARGET = "127.0.0.1"

INTERNET_TARGET = "1.1.1.1"

DNS_TEST_DOMAIN = "example.com"

TCP_TEST_TARGET = "1.1.1.1"

TCP_TEST_PORT = 443

PING_COUNT = 3

PING_TIMEOUT_MS = 1000

TCP_TIMEOUT_MS = 2000


# ==========================================
# HEALTH THRESHOLDS
# ==========================================

GATEWAY_LATENCY_THRESHOLD = 20

INTERNET_LATENCY_THRESHOLD = 150

JITTER_THRESHOLD = 30

DNS_DURATION_THRESHOLD = 1000

TCP_DURATION_THRESHOLD = 1000


# ==========================================
# UTILITIES
# ==========================================

def get_timestamp():

    return datetime.now(
        timezone.utc
    ).isoformat()


def is_number(value):

    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
    )


def create_check(
    name,
    status,
    message,
    recommendation=None,
    evidence=None,
):

    return {
        "name": name,
        "status": status,
        "message": message,
        "recommendation": recommendation,
        "evidence": evidence or {},
    }


# ==========================================
# NETWORK CONFIGURATION
# ==========================================

def get_gateway_information():

    config = get_network_configuration()

    if config.get("status") != "success":

        return {
            "status": "unavailable",
            "interface": None,
            "gateway": None,
            "message": (
                "Wi-Fi configuration unavailable."
            ),
        }

    gateways = config.get("gateway") or []

    gateway = None

    if gateways:

        try:

            gateway = validate_target(
                gateways[0]
            )

        except ValueError:

            gateway = None

    return {
        "status": (
            "success"
            if gateway
            else "unavailable"
        ),

        "interface": config.get("interface"),

        "gateway": gateway,

        "message": (
            "Default gateway detected."
            if gateway
            else "Default gateway not found."
        ),
    }


# ==========================================
# PING ASSESSMENT
# ==========================================

def assess_ping(
    name,
    result,
    latency_threshold=None,
):

    if result is None:

        return create_check(
            name=name,
            status="unknown",
            message="Ping test was not performed.",
            recommendation=(
                "Check the network configuration "
                "before repeating the test."
            ),
        )

    status = result.get("status")

    latency = result.get("latency_ms")

    jitter = result.get("jitter_ms")

    packet_loss = result.get(
        "packet_loss_percent"
    )

    evidence = {
        "target": result.get("target"),
        "collector_status": status,
        "latency_ms": latency,
        "jitter_ms": jitter,
        "packet_loss_percent": packet_loss,
        "packets_sent": result.get(
            "packets_sent"
        ),
        "packets_received": result.get(
            "packets_received"
        ),
    }

    # Measurement unavailable.

    if status not in (
        "success",
        "no_reply",
    ):

        return create_check(
            name=name,
            status="unknown",
            message=(
                "Ping measurement could "
                "not be completed."
            ),
            recommendation=(
                "Check the diagnostic collector "
                "and repeat the measurement."
            ),
            evidence=evidence,
        )

    # No echo reply is not definitive proof
    # that a destination is offline.

    if status == "no_reply":

        return create_check(
            name=name,
            status="warning",
            message=(
                "No ICMP echo replies "
                "were observed."
            ),
            recommendation=(
                "Compare with DNS and TCP results. "
                "ICMP traffic may be filtered."
            ),
            evidence=evidence,
        )

    # ======================================
    # QUALITY ASSESSMENT
    # ======================================

    issues = []

    if (
        is_number(packet_loss)
        and packet_loss > 0
    ):

        issues.append(
            f"Observed packet loss: "
            f"{packet_loss}%."
        )

    if (
        latency_threshold is not None
        and is_number(latency)
        and latency > latency_threshold
    ):

        issues.append(
            f"Average RTT exceeded "
            f"{latency_threshold} ms."
        )

    if (
        is_number(jitter)
        and jitter > JITTER_THRESHOLD
    ):

        issues.append(
            f"RTT variation exceeded "
            f"{JITTER_THRESHOLD} ms."
        )

    if issues:

        return create_check(
            name=name,
            status="warning",
            message=" ".join(issues),
            recommendation=(
                "Repeat the measurement and check "
                "Wi-Fi signal, background traffic, "
                "and possible congestion."
            ),
            evidence=evidence,
        )

    return create_check(
        name=name,
        status="pass",
        message=(
            "ICMP replies were received without "
            "a configured threshold violation."
        ),
        evidence=evidence,
    )


# ==========================================
# DNS ASSESSMENT
# ==========================================

def assess_dns(result):

    status = result.get("status")

    duration = result.get(
        "query_duration_ms"
    )

    evidence = {
        "target": result.get("target"),
        "collector_status": status,
        "query_duration_ms": duration,
        "resolved": result.get("resolved"),
    }

    if (
        status == "success"
        and result.get("resolved") is True
    ):

        if (
            is_number(duration)
            and duration > DNS_DURATION_THRESHOLD
        ):

            return create_check(
                name="DNS Resolution",
                status="warning",
                message=(
                    "DNS resolution succeeded "
                    "but exceeded the configured "
                    "duration threshold."
                ),
                recommendation=(
                    "Repeat the DNS lookup and "
                    "check resolver responsiveness."
                ),
                evidence=evidence,
            )

        return create_check(
            name="DNS Resolution",
            status="pass",
            message=(
                "The requested DNS record "
                "was successfully resolved."
            ),
            evidence=evidence,
        )

    if status in (
        "nxdomain",
        "no_records",
        "servfail",
        "refused",
    ) or (
        status == "timeout"
        and duration is not None
    ):

        return create_check(
            name="DNS Resolution",
            status="fail",
            message=(
                "The DNS test did not obtain "
                "the requested answer."
            ),
            recommendation=(
                "Check the configured DNS resolver "
                "and compare the result with another "
                "authorized resolver."
            ),
            evidence=evidence,
        )

    return create_check(
        name="DNS Resolution",
        status="unknown",
        message=(
            "A reliable DNS result "
            "could not be obtained."
        ),
        recommendation=(
            "Check DNS collector availability "
            "and repeat the lookup."
        ),
        evidence=evidence,
    )


# ==========================================
# TCP ASSESSMENT
# ==========================================

def assess_tcp(result):

    status = result.get("status")

    duration = result.get(
        "connection_time_ms"
    )

    evidence = {
        "target": result.get("target"),
        "port": result.get("port"),
        "collector_status": status,
        "connection_time_ms": duration,
        "connected": result.get("connected"),
    }

    if (
        status == "success"
        and result.get("connected") is True
    ):

        if (
            is_number(duration)
            and duration > TCP_DURATION_THRESHOLD
        ):

            return create_check(
                name="TCP Connectivity",
                status="warning",
                message=(
                    "TCP connection succeeded "
                    "but was slower than the "
                    "configured threshold."
                ),
                recommendation=(
                    "Repeat the TCP test and "
                    "compare with latency results."
                ),
                evidence=evidence,
            )

        return create_check(
            name="TCP Connectivity",
            status="pass",
            message=(
                "TCP connection was successfully "
                "established."
            ),
            evidence=evidence,
        )

    if status in (
        "refused",
        "timeout",
        "unreachable",
        "blocked",
        "reset",
        "failed",
    ) and result.get("connected") is False:

        return create_check(
            name="TCP Connectivity",
            status="fail",
            message=(
                "The TCP connection attempt "
                "was unsuccessful."
            ),
            recommendation=(
                "Check routing, firewall policy, "
                "and destination service availability."
            ),
            evidence=evidence,
        )

    return create_check(
        name="TCP Connectivity",
        status="unknown",
        message=(
            "A reliable TCP connectivity "
            "result could not be obtained."
        ),
        recommendation=(
            "Check local socket availability "
            "and repeat the test."
        ),
        evidence=evidence,
    )


# ==========================================
# RULE-BASED CORRELATION ENGINE
# ==========================================

def evaluate_health(
    loopback,
    gateway,
    internet,
    dns,
    tcp,
):

    checks = [
        assess_ping(
            "Loopback",
            loopback,
        ),

        assess_ping(
            "Default Gateway",
            gateway,
            GATEWAY_LATENCY_THRESHOLD,
        ),

        assess_ping(
            "Internet ICMP",
            internet,
            INTERNET_LATENCY_THRESHOLD,
        ),

        assess_dns(dns),

        assess_tcp(tcp),
    ]

    summary = {
        "total_checks": len(checks),

        "passed": sum(
            check["status"] == "pass"
            for check in checks
        ),

        "warnings": sum(
            check["status"] == "warning"
            for check in checks
        ),

        "failed": sum(
            check["status"] == "fail"
            for check in checks
        ),

        "unknown": sum(
            check["status"] == "unknown"
            for check in checks
        ),
    }

    findings = []

    # Include findings from individual tests.

    for check in checks:

        if check["status"] != "pass":

            findings.append({
                "severity": check["status"],
                "category": check["name"],
                "message": check["message"],
                "recommendation": (
                    check["recommendation"]
                ),
            })

    # ======================================
    # CORRELATION RULE 1
    # DNS failure and TCP failure
    # ======================================

    if (
        checks[3]["status"] == "fail"
        and checks[4]["status"] == "fail"
    ):

        findings.append({
            "severity": "critical",
            "category": "External Connectivity",
            "message": (
                "Both DNS and external TCP "
                "connectivity tests failed."
            ),
            "recommendation": (
                "Check gateway connectivity, "
                "default routes, DNS configuration, "
                "and upstream network availability. "
                "Use traceroute for further diagnosis."
            ),
        })

    # ======================================
    # CORRELATION RULE 2
    # DNS failure with working TCP
    # ======================================

    elif (
        checks[3]["status"] == "fail"
        and tcp.get("connected") is True
    ):

        findings.append({
            "severity": "warning",
            "category": "Possible DNS Issue",
            "message": (
                "Direct TCP connectivity works, "
                "but the DNS test failed. "
                "A DNS-specific issue is possible."
            ),
            "recommendation": (
                "Inspect the system DNS configuration "
                "and test another authorized resolver."
            ),
        })

    # ======================================
    # CORRELATION RULE 3
    # Internet ICMP blocked or unanswered
    # ======================================

    if (
        internet.get("status") == "no_reply"
        and tcp.get("connected") is True
    ):

        findings.append({
            "severity": "warning",
            "category": "Possible ICMP Filtering",
            "message": (
                "Internet ICMP probes received no "
                "reply, but TCP connectivity to "
                "the test target succeeded."
            ),
            "recommendation": (
                "Do not classify the internet "
                "connection as offline based "
                "only on ICMP results."
            ),
        })

    # ======================================
    # CORRELATION RULE 4
    # Gateway not replying but internet works
    # ======================================

    if (
        gateway is not None
        and gateway.get("status") == "no_reply"
        and (
            internet.get("reachable") is True
            or tcp.get("connected") is True
        )
    ):

        findings.append({
            "severity": "warning",
            "category": "Gateway ICMP Response",
            "message": (
                "The gateway did not reply to ICMP, "
                "but external connectivity was observed."
            ),
            "recommendation": (
                "The gateway may filter ICMP, "
                "or another active route may be used. "
                "Check routing before concluding "
                "that the gateway is faulty."
            ),
        })

    # ======================================
    # OVERALL HEALTH CLASSIFICATION
    # ======================================

    if any(
        finding["severity"] == "critical"
        for finding in findings
    ):

        health_status = "critical"

        message = (
            "Multiple external connectivity "
            "tests failed. Further investigation "
            "is required."
        )

    elif (
        summary["failed"] > 0
        or summary["warnings"] > 0
    ):

        health_status = "warning"

        message = (
            "Potential network issues "
            "were detected."
        )

    elif summary["unknown"] > 0:

        health_status = "unknown"

        message = (
            "Insufficient diagnostic evidence "
            "to confirm network health."
        )

    else:

        health_status = "healthy"

        message = (
            "All configured diagnostic "
            "checks passed."
        )

    return {
        "health_status": health_status,
        "message": message,
        "summary": summary,
        "checks": checks,
        "findings": findings,
    }


# ==========================================
# NETWORK HEALTH DIAGNOSTICS ENGINE
# ==========================================

def run_health_assessment():

    start_time = time.perf_counter()

    timestamp = get_timestamp()

    diagnostic_id = str(uuid.uuid4())

    # ======================================
    # 1. NETWORK CONFIGURATION
    # ======================================

    network = get_gateway_information()

    # ======================================
    # 2. LOOPBACK TEST
    # ======================================

    loopback = run_ping_diagnostics(
        target=LOOPBACK_TARGET,
        count=PING_COUNT,
        timeout_ms=PING_TIMEOUT_MS,
    )

    # ======================================
    # 3. DEFAULT GATEWAY TEST
    # ======================================

    gateway = None

    if network["gateway"]:

        gateway = run_ping_diagnostics(
            target=network["gateway"],
            count=PING_COUNT,
            timeout_ms=PING_TIMEOUT_MS,
        )

    # ======================================
    # 4. INTERNET ICMP TEST
    # ======================================

    internet = run_ping_diagnostics(
        target=INTERNET_TARGET,
        count=PING_COUNT,
        timeout_ms=PING_TIMEOUT_MS,
    )

    # ======================================
    # 5. DNS RESOLUTION TEST
    # ======================================

    dns = run_dns_diagnostics(
        target=DNS_TEST_DOMAIN,
        record_type="A",
    )

    # ======================================
    # 6. TCP CONNECTIVITY TEST
    # ======================================

    tcp = run_tcp_diagnostics(
        target=TCP_TEST_TARGET,
        port=TCP_TEST_PORT,
        timeout_ms=TCP_TIMEOUT_MS,
    )

    # ======================================
    # 7. HEALTH EVALUATION
    # ======================================

    assessment = evaluate_health(
        loopback=loopback,
        gateway=gateway,
        internet=internet,
        dns=dns,
        tcp=tcp,
    )

    # ======================================
    # 8. STRUCTURED RESPONSE
    # ======================================

    return {
        "diagnostic_id": diagnostic_id,

        "type": "health_assessment",

        "method": "rule_based",

        "status": "completed",

        "health_status": assessment[
            "health_status"
        ],

        "message": assessment["message"],

        "network": network,

        "thresholds": {
            "gateway_latency_ms": (
                GATEWAY_LATENCY_THRESHOLD
            ),

            "internet_latency_ms": (
                INTERNET_LATENCY_THRESHOLD
            ),

            "jitter_ms": JITTER_THRESHOLD,

            "dns_duration_ms": (
                DNS_DURATION_THRESHOLD
            ),

            "tcp_duration_ms": (
                TCP_DURATION_THRESHOLD
            ),

            "packet_loss_percent": 0,
        },

        "summary": assessment["summary"],

        "checks": assessment["checks"],

        "findings": assessment["findings"],

        "diagnostics": {
            "loopback": loopback,
            "gateway": gateway,
            "internet": internet,
            "dns": dns,
            "tcp": tcp,
        },

        "duration_ms": round(
            (
                time.perf_counter() - start_time
            ) * 1000,
            2,
        ),

        "timestamp": timestamp,

        "completed_at": get_timestamp(),
    }


# ==========================================
# STANDALONE CLI
# ==========================================

if __name__ == "__main__":

    result = run_health_assessment()

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
