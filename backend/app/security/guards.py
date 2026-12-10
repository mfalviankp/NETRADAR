from app.security.config import (
    ALLOWED_CLIENTS,
    ALLOWED_HOSTS,
    ALLOWED_ORIGINS,
    MAX_NETWORK_IDENTITY_HEADER_SIZE,
)


# ==========================================
# HEADER UTILITIES
# ==========================================

def get_header_values(scope, name):

    target = name.lower().encode("ascii")

    return [
        value.decode("latin-1")
        for key, value in scope.get("headers", [])
        if key.lower() == target
    ]


# ==========================================
# LOCAL CLIENT VALIDATION
# ==========================================

def is_local_client(scope):

    client = scope.get("client")

    if not client:
        return False

    return client[0] in ALLOWED_CLIENTS


# ==========================================
# HOST VALIDATION
# ==========================================

def is_trusted_host(scope):

    hosts = get_header_values(
        scope,
        "host",
    )

    # Reject missing or duplicate Host headers.

    if len(hosts) != 1:
        return False

    return hosts[0].lower() in ALLOWED_HOSTS


# ==========================================
# ORIGIN VALIDATION
# ==========================================

def is_trusted_origin(scope):

    origins = get_header_values(
        scope,
        "origin",
    )

    if len(origins) > 1:
        return False

    # Allow trusted non-browser clients
    # such as PowerShell and local scripts.

    if not origins:

        fetch_sites = get_header_values(
            scope,
            "sec-fetch-site",
        )

        # Reject cross-site browser requests
        # without an explicitly trusted origin.

        if "cross-site" in fetch_sites:
            return False

        return True

    return origins[0] in ALLOWED_ORIGINS


# ==========================================
# NETWORK IDENTITY HEADER VALIDATION
# ==========================================

def validate_network_identity_header(scope):

    values = get_header_values(
        scope,
        "x-network-identity",
    )

    if len(values) > 1:

        return (
            400,
            "Duplicate network identity header.",
        )

    if values:

        if len(values[0]) > MAX_NETWORK_IDENTITY_HEADER_SIZE:

            return (
                431,
                "Network identity header is too large.",
            )

    return None


# ==========================================
# COMBINED ACCESS VALIDATION
# ==========================================

def validate_access(scope):

    if not is_local_client(scope):

        return (
            403,
            "NETRADAR is restricted to local access.",
        )

    if not is_trusted_host(scope):

        return (
            403,
            "Invalid request host.",
        )

    if not is_trusted_origin(scope):

        return (
            403,
            "Request origin is not allowed.",
        )

    return validate_network_identity_header(
        scope
    )
