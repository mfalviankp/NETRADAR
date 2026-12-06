import argparse
import errno
import json
import socket
import time
import uuid

from datetime import datetime, timezone

from app.diagnostics.ping_diagnostics import (
    validate_target,
)


# ==========================================
# CONFIGURATION
# ==========================================

DEFAULT_PORT = 443
DEFAULT_TIMEOUT_MS = 2000

MIN_PORT = 1
MAX_PORT = 65535

MIN_TIMEOUT_MS = 100
MAX_TIMEOUT_MS = 5000


# ==========================================
# COMMON SERVICE LABELS
# ==========================================

COMMON_SERVICES = {
    21: "FTP",
    22: "SSH",
    23: "Telnet",
    25: "SMTP",
    53: "DNS",
    80: "HTTP",
    110: "POP3",
    143: "IMAP",
    443: "HTTPS",
    465: "SMTPS",
    587: "SMTP Submission",
    993: "IMAPS",
    995: "POP3S",
    3306: "MySQL",
    3389: "RDP",
    5432: "PostgreSQL",
    5173: "Vite Development Server",
    6379: "Redis",
    8000: "Development Web Server",
    8080: "Alternative HTTP",
}


# ==========================================
# UTILITIES
# ==========================================

def get_timestamp():

    return datetime.now(
        timezone.utc
    ).isoformat()


def get_service_hint(port):

    return COMMON_SERVICES.get(
        port,
        "Unknown Service",
    )


# ==========================================
# INPUT VALIDATION
# ==========================================

def validate_parameters(port, timeout_ms):

    if (
        type(port) is not int
        or not MIN_PORT <= port <= MAX_PORT
    ):

        raise ValueError(
            f"Port must be between "
            f"{MIN_PORT} and {MAX_PORT}."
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
# DEFAULT RESPONSE
# ==========================================

def build_response(
    target,
    port,
    timeout_ms,
):

    return {
        "diagnostic_id": str(uuid.uuid4()),

        "type": "tcp",

        "protocol": "TCP",

        "ip_version": 4,

        "status": "unavailable",

        "message": None,

        "error": None,

        "error_code": None,

        "target": target,

        "port": port,

        "service_hint": None,

        "connected": None,

        "parameters": {
            "timeout_ms": timeout_ms,
            "attempts": 1,
        },

        "local_endpoint": {
            "ip_address": None,
            "port": None,
        },

        "remote_endpoint": {
            "ip_address": None,
            "port": None,
        },

        "connection_time_ms": None,

        "attempt_duration_ms": None,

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
        (
            time.perf_counter()
            - start_time
        ) * 1000,
        2,
    )

    response["completed_at"] = (
        get_timestamp()
    )

    return response


# ==========================================
# SOCKET ERROR CLASSIFICATION
# ==========================================

def classify_socket_error(error):

    code = getattr(
        error,
        "winerror",
        None,
    )

    if code is None:

        code = getattr(
            error,
            "errno",
            None,
        )

    # Connection refused.

    if (
        isinstance(
            error,
            ConnectionRefusedError,
        )
        or code in (
            errno.ECONNREFUSED,
            10061,
        )
    ):

        return (
            "refused",
            "The TCP connection was refused. "
            "The service may not be listening "
            "or a network policy rejected it.",
            code,
        )

    # Connection timeout.

    if (
        isinstance(
            error,
            TimeoutError,
        )
        or code in (
            errno.ETIMEDOUT,
            10060,
        )
    ):

        return (
            "timeout",
            "The TCP connection attempt timed out. "
            "The destination may be unreachable "
            "or traffic may be filtered.",
            code,
        )

    # Network or host unreachable.

    if code in (
        errno.ENETUNREACH,
        errno.EHOSTUNREACH,
        10051,
        10065,
    ):

        return (
            "unreachable",
            "The operating system reported "
            "that the destination network "
            "or host is unreachable.",
            code,
        )

    # Network subsystem unavailable.

    if code in (
        errno.ENETDOWN,
        10050,
    ):

        return (
            "unavailable",
            "The local network subsystem "
            "is unavailable.",
            code,
        )

    # Access denied.

    if (
        isinstance(
            error,
            PermissionError,
        )
        or code in (
            errno.EACCES,
            10013,
        )
    ):

        return (
            "blocked",
            "The socket operation was denied "
            "by a local permission or policy.",
            code,
        )

    # Connection reset.

    if code in (
        errno.ECONNRESET,
        10054,
    ):

        return (
            "reset",
            "The TCP connection attempt "
            "was reset.",
            code,
        )

    # Unclassified socket failure.

    return (
        "failed",
        "The TCP connection attempt failed.",
        code,
    )


# ==========================================
# TCP DIAGNOSTICS ENGINE
# ==========================================

def run_tcp_diagnostics(
    target,
    port=DEFAULT_PORT,
    timeout_ms=DEFAULT_TIMEOUT_MS,
):

    start_time = time.perf_counter()

    response = build_response(
        target=target,
        port=port,
        timeout_ms=timeout_ms,
    )


    # ======================================
    # INPUT VALIDATION
    # ======================================

    try:

        target = validate_target(target)

        validate_parameters(
            port,
            timeout_ms,
        )

        response["target"] = target

        response["service_hint"] = (
            get_service_hint(port)
        )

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
    # CREATE TCP SOCKET
    # ======================================

    connection_established = False

    attempt_start = None

    try:

        with socket.socket(
            socket.AF_INET,
            socket.SOCK_STREAM,
        ) as tcp_socket:

            tcp_socket.settimeout(
                timeout_ms / 1000
            )

            # Measure the connection attempt.

            attempt_start = (
                time.perf_counter()
            )

            # Exactly one connection attempt.

            tcp_socket.connect(
                (
                    target,
                    port,
                )
            )

            elapsed_ms = round(
                (
                    time.perf_counter()
                    - attempt_start
                ) * 1000,
                2,
            )

            connection_established = True

            response["status"] = "success"

            response["connected"] = True

            response["connection_time_ms"] = (
                elapsed_ms
            )

            response["attempt_duration_ms"] = (
                elapsed_ms
            )

            response["message"] = (
                "TCP connection established "
                "successfully."
            )


            # ==================================
            # ENDPOINT INFORMATION
            # ==================================

            try:

                local_ip, local_port = (
                    tcp_socket.getsockname()
                )

                response["local_endpoint"] = {
                    "ip_address": local_ip,
                    "port": local_port,
                }

                remote_ip, remote_port = (
                    tcp_socket.getpeername()
                )

                response["remote_endpoint"] = {
                    "ip_address": remote_ip,
                    "port": remote_port,
                }

            except OSError:

                response["message"] = (
                    "TCP connection established, "
                    "but endpoint metadata "
                    "could not be fully collected."
                )


            # The context manager automatically
            # closes the connection.
            # No application payload is sent.


    # ======================================
    # CONNECTION FAILURE
    # ======================================

    except OSError as error:

        if connection_established:

            response["message"] = (
                "TCP connection established, "
                "but socket cleanup reported "
                "an error."
            )

        else:

            status, message, code = (
                classify_socket_error(error)
            )

            response["status"] = status

            response["message"] = message

            response["error"] = (
                type(error).__name__
            )

            response["error_code"] = code

            response["connected"] = (
                False
                if attempt_start is not None
                else None
            )

            if attempt_start is not None:

                response["attempt_duration_ms"] = (
                    round(
                        (
                            time.perf_counter()
                            - attempt_start
                        ) * 1000,
                        2,
                    )
                )


    # ======================================
    # FINAL RESPONSE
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
            "NETRADAR TCP Connectivity Diagnostics"
        )
    )

    parser.add_argument(
        "target",
        help="Authorized destination IPv4 address",
    )

    parser.add_argument(
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help="Destination TCP port",
    )

    parser.add_argument(
        "--timeout-ms",
        type=int,
        default=DEFAULT_TIMEOUT_MS,
        help="Connection timeout in milliseconds",
    )

    args = parser.parse_args()

    result = run_tcp_diagnostics(
        target=args.target,
        port=args.port,
        timeout_ms=args.timeout_ms,
    )

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
