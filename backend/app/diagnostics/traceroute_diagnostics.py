import argparse
import ipaddress
import json
import platform
import re
import subprocess
import time
import uuid

from datetime import datetime, timezone
from statistics import mean

from app.diagnostics.ping_diagnostics import (
    validate_target,
)


# ==========================================
# CONFIGURATION
# ==========================================

DEFAULT_MAX_HOPS = 20
DEFAULT_TIMEOUT_MS = 1000

MIN_HOPS = 1
MAX_HOPS = 20

MIN_TIMEOUT_MS = 100
MAX_TIMEOUT_MS = 1000

PROBES_PER_HOP = 3


# ==========================================
# OUTPUT PATTERNS
# ==========================================

PROBE_PATTERN = r"(?:\*|<?\s*\d+\s*ms)"

HOP_PATTERN = re.compile(
    rf"^\s*(?P<hop>\d+)\s+"
    rf"(?P<probe1>{PROBE_PATTERN})\s+"
    rf"(?P<probe2>{PROBE_PATTERN})\s+"
    rf"(?P<probe3>{PROBE_PATTERN})"
    rf"(?:\s+(?P<destination>.*))?\s*$",
    re.IGNORECASE,
)


# ==========================================
# UTILITIES
# ==========================================

def get_timestamp():

    return datetime.now(
        timezone.utc
    ).isoformat()


def validate_parameters(
    max_hops,
    timeout_ms,
):

    if (
        type(max_hops) is not int
        or not MIN_HOPS <= max_hops <= MAX_HOPS
    ):

        raise ValueError(
            f"Maximum hops must be between "
            f"{MIN_HOPS} and {MAX_HOPS}."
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
# PROBE PARSER
# ==========================================

def parse_probe(value, sequence):

    value = value.strip()

    if value == "*":

        return {
            "sequence": sequence,
            "status": "no_reply",
            "rtt_ms": None,
            "upper_bound_ms": None,
            "display": "*",
        }

    match = re.fullmatch(
        r"(?P<less><)?\s*(?P<rtt>\d+)\s*ms",
        value,
        re.IGNORECASE,
    )

    if not match:

        return {
            "sequence": sequence,
            "status": "unknown",
            "rtt_ms": None,
            "upper_bound_ms": None,
            "display": value,
        }

    rtt = int(match.group("rtt"))

    # Windows may report "<1 ms".
    # Preserve this as an upper bound.

    if match.group("less"):

        return {
            "sequence": sequence,
            "status": "reply",
            "rtt_ms": None,
            "upper_bound_ms": rtt,
            "display": f"<{rtt} ms",
        }

    return {
        "sequence": sequence,
        "status": "reply",
        "rtt_ms": rtt,
        "upper_bound_ms": None,
        "display": f"{rtt} ms",
    }


# ==========================================
# HOP ADDRESS PARSER
# ==========================================

def parse_hop_address(value):

    if not value:
        return None

    # With -d, tracert normally displays
    # an IPv4 address without a hostname.

    candidate = value.strip().split()[0]

    try:

        return str(
            ipaddress.IPv4Address(candidate)
        )

    except ValueError:

        return None


# ==========================================
# TRACEROUTE OUTPUT PARSER
# ==========================================

def parse_traceroute_output(
    output,
    target,
    max_hops,
):

    hops = []

    seen_hops = set()

    for line in output.splitlines():

        match = HOP_PATTERN.fullmatch(line)

        if not match:
            continue

        hop_number = int(
            match.group("hop")
        )

        if not 1 <= hop_number <= max_hops:
            continue

        if hop_number in seen_hops:
            continue

        seen_hops.add(hop_number)

        # Parse all three probes.

        probes = [
            parse_probe(
                match.group(f"probe{i}"),
                i,
            )
            for i in range(
                1,
                PROBES_PER_HOP + 1,
            )
        ]

        address = parse_hop_address(
            match.group("destination")
        )

        successful_probes = [
            probe
            for probe in probes
            if probe["status"] == "reply"
        ]

        exact_rtts = [
            probe["rtt_ms"]
            for probe in successful_probes
            if probe["rtt_ms"] is not None
        ]

        received = len(
            successful_probes
        )

        unanswered = sum(
            probe["status"] == "no_reply"
            for probe in probes
        )

        has_bounded_rtt = any(
            probe["upper_bound_ms"] is not None
            for probe in probes
        )

        # An average is returned only if all
        # observed RTT values are numeric.

        average_rtt = (
            round(mean(exact_rtts), 2)
            if exact_rtts and not has_bounded_rtt
            else None
        )

        is_destination = (
            address == target
            and received > 0
        )

        if is_destination:

            status = "destination"

        elif received == 0:

            status = "no_reply"

        elif received < PROBES_PER_HOP:

            status = "partial"

        else:

            status = "responded"

        hops.append({
            "hop": hop_number,
            "ip_address": address,
            "status": status,
            "is_destination": is_destination,

            "probes_sent": PROBES_PER_HOP,
            "probes_received": received,
            "probes_unanswered": unanswered,

            "average_rtt_ms": average_rtt,

            "min_rtt_ms": (
                min(exact_rtts)
                if exact_rtts and not has_bounded_rtt
                else None
            ),

            "max_rtt_ms": (
                max(exact_rtts)
                if exact_rtts and not has_bounded_rtt
                else None
            ),

            "has_bounded_rtt": has_bounded_rtt,

            "probes": probes,
        })

    return sorted(
        hops,
        key=lambda hop: hop["hop"],
    )


# ==========================================
# DEFAULT RESPONSE
# ==========================================

def build_response(
    target,
    max_hops,
    timeout_ms,
):

    return {
        "diagnostic_id": str(uuid.uuid4()),

        "type": "traceroute",

        "protocol": "ICMP",

        "ip_version": 4,

        "status": "unavailable",

        "message": None,

        "error": None,

        "target": target,

        "destination_reached": None,

        "parameters": {
            "max_hops": max_hops,
            "timeout_ms": timeout_ms,
            "probes_per_hop": PROBES_PER_HOP,
            "resolve_hostnames": False,
        },

        "summary": {
            "total_hops": 0,
            "responded_hops": 0,
            "unanswered_hops": 0,
            "partial_hops": 0,
            "destination_hop": None,
            "destination_rtt_ms": None,
        },

        "hops": [],

        "duration_ms": None,

        "timestamp": get_timestamp(),

        "completed_at": None,
    }


# ==========================================
# RESPONSE FINALIZATION
# ==========================================

def finalize_response(
    response,
    start_time,
):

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
# TRACEROUTE SUMMARY
# ==========================================

def build_summary(hops):

    destination = next(
        (
            hop
            for hop in hops
            if hop["is_destination"]
        ),
        None,
    )

    return {
        "total_hops": len(hops),

        "responded_hops": sum(
            hop["probes_received"] > 0
            for hop in hops
        ),

        "unanswered_hops": sum(
            hop["probes_received"] == 0
            for hop in hops
        ),

        "partial_hops": sum(
            0 < hop["probes_received"] < PROBES_PER_HOP
            for hop in hops
        ),

        "destination_hop": (
            destination["hop"]
            if destination
            else None
        ),

        "destination_rtt_ms": (
            destination["average_rtt_ms"]
            if destination
            else None
        ),
    }


# ==========================================
# TRACEROUTE DIAGNOSTICS ENGINE
# ==========================================

def run_traceroute_diagnostics(
    target,
    max_hops=DEFAULT_MAX_HOPS,
    timeout_ms=DEFAULT_TIMEOUT_MS,
):

    start_time = time.perf_counter()

    response = build_response(
        target,
        max_hops,
        timeout_ms,
    )

    # ======================================
    # INPUT VALIDATION
    # ======================================

    try:

        target = validate_target(target)

        validate_parameters(
            max_hops,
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
    # PLATFORM VALIDATION
    # ======================================

    if platform.system() != "Windows":

        response["message"] = (
            "Traceroute diagnostics unavailable."
        )

        response["error"] = (
            "Windows operating system required."
        )

        return finalize_response(
            response,
            start_time,
        )

    # ======================================
    # BUILD WINDOWS COMMAND
    # ======================================

    command = [
        "tracert.exe",

        "-4",

        "-d",

        "-h",
        str(max_hops),

        "-w",
        str(timeout_ms),

        target,
    ]

    # Maximum probe waiting time
    # plus process overhead allowance.

    process_timeout = (
        15
        + max_hops
        * PROBES_PER_HOP
        * (timeout_ms / 1000)
    )

    # ======================================
    # EXECUTE TRACEROUTE
    # ======================================

    try:

        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            errors="replace",
            timeout=process_timeout,
            creationflags=subprocess.CREATE_NO_WINDOW,
            shell=False,
        )

    except subprocess.TimeoutExpired:

        response["message"] = (
            "Traceroute exceeded the execution limit."
        )

        response["error"] = (
            "Traceroute process timed out."
        )

        return finalize_response(
            response,
            start_time,
        )

    except FileNotFoundError:

        response["message"] = (
            "Traceroute diagnostics unavailable."
        )

        response["error"] = (
            "Windows tracert.exe was not found."
        )

        return finalize_response(
            response,
            start_time,
        )

    except OSError:

        response["message"] = (
            "Unable to execute traceroute."
        )

        response["error"] = (
            "Traceroute process execution failed."
        )

        return finalize_response(
            response,
            start_time,
        )

    # ======================================
    # PARSE TRACEROUTE RESULTS
    # ======================================

    hops = parse_traceroute_output(
        output=result.stdout,
        target=target,
        max_hops=max_hops,
    )

    if not hops:

        response["message"] = (
            "No supported traceroute hop records "
            "could be parsed."
        )

        response["error"] = (
            f"No usable output. "
            f"Process exit code: {result.returncode}."
        )

        return finalize_response(
            response,
            start_time,
        )

    response["hops"] = hops

    response["summary"] = build_summary(
        hops
    )

    reached = any(
        hop["is_destination"]
        for hop in hops
    )

    response["destination_reached"] = reached

    # ======================================
    # RESULT INTERPRETATION
    # ======================================

    if reached and result.returncode == 0:

        response["status"] = "success"

        response["message"] = (
            "Traceroute reported a reply "
            "from the destination."
        )

    elif result.returncode != 0:

        response["status"] = "partial"

        response["message"] = (
            "Some hop records were collected, "
            "but the traceroute process "
            "reported an error."
        )

        response["error"] = (
            f"Process exit code: {result.returncode}."
        )

    elif response["summary"]["responded_hops"] == 0:

        response["status"] = "no_reply"

        response["message"] = (
            "No responding hops were observed. "
            "ICMP traffic may be filtered "
            "or the destination may be unreachable."
        )

    else:

        response["status"] = "partial"

        response["message"] = (
            "Intermediate hop information was "
            "collected, but a reply from the "
            "destination was not confirmed."
        )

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
            "NETRADAR Traceroute Diagnostics"
        )
    )

    parser.add_argument(
        "target",
        help="Authorized destination IPv4 address",
    )

    parser.add_argument(
        "--max-hops",
        type=int,
        default=DEFAULT_MAX_HOPS,
        help="Maximum number of hops",
    )

    parser.add_argument(
        "--timeout-ms",
        type=int,
        default=DEFAULT_TIMEOUT_MS,
        help="Timeout per probe in milliseconds",
    )

    args = parser.parse_args()

    result = run_traceroute_diagnostics(
        target=args.target,
        max_hops=args.max_hops,
        timeout_ms=args.timeout_ms,
    )

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
