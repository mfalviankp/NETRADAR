import ipaddress

from threading import Lock

from app.diagnostics.ping_diagnostics import (
    run_ping_diagnostics,
    validate_target,
)

from app.diagnostics.traceroute_diagnostics import (
    run_traceroute_diagnostics,
)

from app.diagnostics.dns_diagnostics import (
    run_dns_diagnostics,
    validate_domain,
    validate_ptr_target,
    validate_record_type,
)

from app.diagnostics.tcp_diagnostics import (
    run_tcp_diagnostics,
)

from app.diagnostics.health_assessment import (
    run_health_assessment,
    get_gateway_information,
)


# ==========================================
# DIAGNOSTIC ACCESS POLICY
# ==========================================

ALLOWED_ICMP_TARGETS = {
    "127.0.0.1",
    "1.1.1.1",
    "8.8.8.8",
}

ALLOWED_TCP_ENDPOINTS = {
    ("127.0.0.1", 8000),
    ("127.0.0.1", 5173),
    ("1.1.1.1", 443),
}

ALLOWED_DNS_SERVERS = {
    "1.1.1.1",
    "8.8.8.8",
}

ALLOWED_DNS_NAMES = {
    "example.com.",
    "www.example.com.",
    "google.com.",
    "www.google.com.",
    "gmail.com.",
    "netradar-test.invalid.",
}

ALLOWED_PTR_TARGETS = {
    "127.0.0.1",
    "::1",
    "1.1.1.1",
    "8.8.8.8",
}


# ==========================================
# CONCURRENCY CONTROL
# ==========================================

MAX_CONCURRENT_DIAGNOSTICS = 1

_diagnostic_lock = Lock()


# ==========================================
# CUSTOM EXCEPTIONS
# ==========================================

class DiagnosticsBusy(Exception):

    pass


class InvalidDiagnosticInput(Exception):

    pass


class DiagnosticTargetNotAllowed(Exception):

    pass


# ==========================================
# IPV4 TARGET VALIDATION
# ==========================================

def normalize_ipv4(target):

    try:

        return validate_target(target)

    except ValueError as error:

        raise InvalidDiagnosticInput(
            str(error)
        ) from None


# ==========================================
# ICMP TARGET POLICY
# ==========================================

def validate_icmp_target(target):

    target = normalize_ipv4(target)

    if target in ALLOWED_ICMP_TARGETS:

        return target

    # Allow the currently configured Wi-Fi gateway.

    network = get_gateway_information()

    gateway = network.get("gateway")

    if (
        network.get("status") == "success"
        and gateway is not None
        and target == gateway
    ):

        return target

    raise DiagnosticTargetNotAllowed(
        "The destination is not included "
        "in the NETRADAR diagnostic target policy."
    )


# ==========================================
# TCP DESTINATION POLICY
# ==========================================

def validate_tcp_endpoint(target, port):

    target = normalize_ipv4(target)

    endpoint = (
        target,
        port,
    )

    if endpoint not in ALLOWED_TCP_ENDPOINTS:

        raise DiagnosticTargetNotAllowed(
            "The requested TCP endpoint "
            "is not allowed by the diagnostic policy."
        )

    return target


# ==========================================
# DNS TARGET POLICY
# ==========================================

def validate_dns_request(
    target,
    record_type,
    server,
):

    try:

        record_type = validate_record_type(
            record_type
        )

        if record_type == "PTR":

            validate_ptr_target(target)

            target = str(
                ipaddress.ip_address(
                    target.strip()
                )
            )

            if target not in ALLOWED_PTR_TARGETS:

                raise DiagnosticTargetNotAllowed(
                    "This reverse DNS target is not allowed."
                )

        else:

            target = validate_domain(target)

            if target not in ALLOWED_DNS_NAMES:

                raise DiagnosticTargetNotAllowed(
                    "The domain is not included "
                    "in the diagnostic DNS policy."
                )

    except ValueError as error:

        raise InvalidDiagnosticInput(
            str(error)
        ) from None

    # Validate optional external DNS resolver.

    if server is not None:

        server = normalize_ipv4(server)

        if server not in ALLOWED_DNS_SERVERS:

            raise DiagnosticTargetNotAllowed(
                "The requested DNS resolver "
                "is not allowed."
            )

        # Avoid sending local reverse lookup
        # queries to a public resolver.

        if (
            record_type == "PTR"
            and not ipaddress.ip_address(target).is_global
        ):

            raise DiagnosticTargetNotAllowed(
                "Local reverse DNS queries cannot "
                "be sent to a custom public resolver."
            )

    return (
        target,
        record_type,
        server,
    )


# ==========================================
# PING SERVICE
# ==========================================

def execute_ping(
    target,
    count=5,
    timeout_ms=1000,
):

    target = validate_icmp_target(target)

    return run_ping_diagnostics(
        target=target,
        count=count,
        timeout_ms=timeout_ms,
    )


# ==========================================
# TRACEROUTE SERVICE
# ==========================================

def execute_traceroute(
    target,
    max_hops=20,
    timeout_ms=1000,
):

    target = validate_icmp_target(target)

    return run_traceroute_diagnostics(
        target=target,
        max_hops=max_hops,
        timeout_ms=timeout_ms,
    )


# ==========================================
# DNS SERVICE
# ==========================================

def execute_dns(
    target,
    record_type="A",
    server=None,
):

    target, record_type, server = (
        validate_dns_request(
            target,
            record_type,
            server,
        )
    )

    return run_dns_diagnostics(
        target=target,
        record_type=record_type,
        server=server,
    )


# ==========================================
# TCP SERVICE
# ==========================================

def execute_tcp(
    target,
    port=443,
    timeout_ms=2000,
):

    target = validate_tcp_endpoint(
        target,
        port,
    )

    return run_tcp_diagnostics(
        target=target,
        port=port,
        timeout_ms=timeout_ms,
    )


# ==========================================
# NETWORK HEALTH SERVICE
# ==========================================

def execute_health_assessment():

    return run_health_assessment()


# ==========================================
# DIAGNOSTIC OPERATION REGISTRY
# ==========================================

DIAGNOSTIC_OPERATIONS = {
    "ping": execute_ping,
    "traceroute": execute_traceroute,
    "dns": execute_dns,
    "tcp": execute_tcp,
    "health_assessment": execute_health_assessment,
}


# ==========================================
# DIAGNOSTICS EXECUTION MANAGER
# ==========================================

def execute_diagnostic(
    operation,
    parameters=None,
):

    handler = DIAGNOSTIC_OPERATIONS.get(
        operation
    )

    if handler is None:

        raise InvalidDiagnosticInput(
            "Unsupported diagnostic operation."
        )

    # Do not queue additional diagnostics.

    acquired = _diagnostic_lock.acquire(
        blocking=False
    )

    if not acquired:

        raise DiagnosticsBusy(
            "Another diagnostic operation "
            "is currently running."
        )

    try:

        return handler(
            **(parameters or {})
        )

    finally:

        # Always release the slot, including
        # when an unexpected error occurs.

        _diagnostic_lock.release()
