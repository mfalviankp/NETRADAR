import argparse
import ipaddress
import json
import time
import uuid

from datetime import datetime, timezone

from app.collectors.latency_collector import (
    measure_latency,
)


# ==========================================
# CONFIGURATION
# ==========================================

DEFAULT_COUNT = 5
DEFAULT_TIMEOUT_MS = 1000

MIN_COUNT = 2
MAX_COUNT = 10

MIN_TIMEOUT_MS = 100
MAX_TIMEOUT_MS = 2000


# ==========================================
# UTILITIES
# ==========================================

def get_timestamp():

    return datetime.now(
        timezone.utc
    ).isoformat()


def validate_target(target):

    if not isinstance(target, str):
        raise ValueError(
            "Target must be an IPv4 address."
        )

    target = target.strip()

    if not target:
        raise ValueError(
            "Target is required."
        )

    try:

        address = ipaddress.IPv4Address(target)

    except ValueError:

        raise ValueError(
            "Invalid IPv4 address."
        ) from None

    # Reject unsupported destination types.

    if (
        address.is_multicast
        or address.is_unspecified
        or address.is_reserved
        or address == ipaddress.IPv4Address(
            "255.255.255.255"
        )
    ):

        raise ValueError(
            "Unsupported destination address."
        )

    return str(address)


def validate_parameters(count, timeout_ms):

    if (
        type(count) is not int
        or not MIN_COUNT <= count <= MAX_COUNT
    ):

        raise ValueError(
            f"Packet count must be between "
            f"{MIN_COUNT} and {MAX_COUNT}."
        )

    if (
        type(timeout_ms) is not int
        or not MIN_TIMEOUT_MS <= timeout_ms <= MAX_TIMEOUT_MS
    ):

        raise ValueError(
            f"Timeout must be between "
            f"{MIN_TIMEOUT_MS} and "
            f"{MAX_TIMEOUT_MS} milliseconds."
        )


# ==========================================
# DEFAULT DIAGNOSTIC RESPONSE
# ==========================================

def build_response(
    diagnostic_id,
    target,
    count,
    timeout_ms,
    timestamp,
):

    return {
        "diagnostic_id": diagnostic_id,

        "type": "ping",

        "protocol": "ICMP",

        "ip_version": 4,

        "status": "unavailable",

        "message": None,

        "error": None,

        "target": target,

        "reachable": None,

        "parameters": {
            "count": count,
            "timeout_ms": timeout_ms,
        },

        "latency_ms": None,
        "min_latency_ms": None,
        "max_latency_ms": None,
        "jitter_ms": None,

        "packet_loss_percent": None,

        "packets_sent": None,
        "packets_received": None,
        "packets_lost": None,

        "samples": [],

        "duration_ms": None,

        "timestamp": timestamp,

        "completed_at": None,
    }


# ==========================================
# RESPONSE FINALIZATION
# ==========================================

def finalize_response(response, start_time):

    response["duration_ms"] = round(
        (time.perf_counter() - start_time)
        * 1000,
        2,
    )

    response["completed_at"] = (
        get_timestamp()
    )

    return response


# ==========================================
# PING DIAGNOSTICS ENGINE
# ==========================================

def run_ping_diagnostics(
    target,
    count=DEFAULT_COUNT,
    timeout_ms=DEFAULT_TIMEOUT_MS,
):

    start_time = time.perf_counter()

    timestamp = get_timestamp()

    diagnostic_id = str(uuid.uuid4())

    response = build_response(
        diagnostic_id=diagnostic_id,
        target=target,
        count=count,
        timeout_ms=timeout_ms,
        timestamp=timestamp,
    )


    # ======================================
    # INPUT VALIDATION
    # ======================================

    try:

        target = validate_target(target)

        validate_parameters(
            count,
            timeout_ms,
        )

        response["target"] = target

    except ValueError as error:

        response["message"] = (
            "Invalid diagnostic input."
        )

        response["error"] = str(error)

        return finalize_response(
            response,
            start_time,
        )


    # ======================================
    # REUSE EXISTING LATENCY COLLECTOR
    # ======================================

    result = measure_latency(
        target=target,
        count=count,
        timeout_ms=timeout_ms,
    )


    # ======================================
    # COLLECTOR ERROR HANDLING
    # ======================================

    if result.get("status") not in (
        "success",
        "no_reply",
    ):

        response["message"] = (
            "Unable to complete ping diagnostics."
        )

        response["error"] = result.get(
            "error",
            "Ping measurement unavailable.",
        )

        return finalize_response(
            response,
            start_time,
        )


    # ======================================
    # TRANSFER MEASUREMENT RESULTS
    # ======================================

    measurement_fields = (
        "status",
        "reachable",
        "latency_ms",
        "min_latency_ms",
        "max_latency_ms",
        "jitter_ms",
        "packet_loss_percent",
        "packets_sent",
        "packets_received",
        "packets_lost",
        "samples",
    )

    for field in measurement_fields:

        response[field] = result.get(
            field,
            response[field],
        )


    # ======================================
    # DIAGNOSTIC INTERPRETATION
    # ======================================

    if response["status"] == "no_reply":

        response["message"] = (
            "No ICMP echo replies were received. "
            "The destination may be unreachable "
            "or ICMP traffic may be filtered."
        )

    elif response["packets_lost"] > 0:

        response["message"] = (
            "ICMP echo replies were received, "
            "but some probes were unsuccessful."
        )

    else:

        response["message"] = (
            "All ICMP echo requests received "
            "successful replies."
        )


    # ======================================
    # FINAL DIAGNOSTIC RESPONSE
    # ======================================

    return finalize_response(
        response,
        start_time,
    )


# ==========================================
# STANDALONE CLI
# ==========================================

if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description=(
            "NETRADAR Ping Diagnostics"
        )
    )

    parser.add_argument(
        "target",
        help="Authorized destination IPv4 address",
    )

    parser.add_argument(
        "--count",
        type=int,
        default=DEFAULT_COUNT,
        help="Number of ICMP echo requests",
    )

    parser.add_argument(
        "--timeout-ms",
        type=int,
        default=DEFAULT_TIMEOUT_MS,
        help="Timeout per request in milliseconds",
    )

    args = parser.parse_args()

    result = run_ping_diagnostics(
        target=args.target,
        count=args.count,
        timeout_ms=args.timeout_ms,
    )

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
