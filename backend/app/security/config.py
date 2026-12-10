# ==========================================
# NETRADAR SECURITY CONFIGURATION
# ==========================================

ALLOWED_CLIENTS = frozenset({
    "127.0.0.1",
    "::1",
})


ALLOWED_HOSTS = frozenset({
    "127.0.0.1:8000",
    "localhost:8000",
    "[::1]:8000",
})


FRONTEND_ORIGINS = (
    "http://127.0.0.1:5173",
    "http://localhost:5173",
)


ALLOWED_ORIGINS = frozenset({
    *FRONTEND_ORIGINS,
    "http://127.0.0.1:8000",
    "http://localhost:8000",
})


MAX_NETWORK_IDENTITY_HEADER_SIZE = 4096


# ==========================================
# SECURITY RESPONSE HEADERS
# ==========================================

SECURITY_HEADERS = {

    "Cache-Control": "no-store",

    "X-Content-Type-Options": "nosniff",

    "X-Frame-Options": "DENY",

    "Referrer-Policy": "no-referrer",

    "Permissions-Policy": (
        "camera=(), "
        "microphone=(), "
        "geolocation=()"
    ),

}
