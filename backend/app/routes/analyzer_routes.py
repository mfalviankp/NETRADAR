import time

from threading import Lock

from fastapi import APIRouter

from app.collectors.wifi_scanner import (
    scan_wifi_networks,
)


# ==========================================
# ROUTER CONFIGURATION
# ==========================================

router = APIRouter(
    prefix="/api/analyzer",
    tags=["Wi-Fi Analyzer"],
)


# ==========================================
# CACHE CONFIGURATION
# ==========================================

WIFI_CACHE_TTL = 15
WIFI_ERROR_CACHE_TTL = 5

_wifi_cache = None
_wifi_cache_time = 0.0

_wifi_scan_lock = Lock()


# ==========================================
# CACHE UTILITIES
# ==========================================

def get_cache_ttl(result):

    if result.get("status") in (
        "success",
        "partial",
    ):
        return WIFI_CACHE_TTL

    return WIFI_ERROR_CACHE_TTL


def build_response(
    result,
    cached,
    age,
    ttl,
):

    return {
        **result,

        "cache": {
            "cached": cached,

            "age_seconds": round(
                age,
                2,
            ),

            "ttl_seconds": ttl,

            "remaining_seconds": round(
                max(0, ttl - age),
                2,
            ),
        },
    }


# ==========================================
# WIFI ANALYZER ENDPOINT
# ==========================================

@router.get("/wifi")
def get_wifi_analyzer():

    global _wifi_cache
    global _wifi_cache_time

    # Prevent overlapping scan requests.

    with _wifi_scan_lock:

        current_time = time.monotonic()

        # ==================================
        # CHECK EXISTING CACHE
        # ==================================

        if _wifi_cache is not None:

            cache_age = (
                current_time - _wifi_cache_time
            )

            cache_ttl = get_cache_ttl(
                _wifi_cache
            )

            if cache_age < cache_ttl:

                return build_response(
                    result=_wifi_cache,
                    cached=True,
                    age=cache_age,
                    ttl=cache_ttl,
                )

        # ==================================
        # RETRIEVE WIFI DATA
        # ==================================

        result = scan_wifi_networks()

        # ==================================
        # UPDATE CACHE
        # ==================================

        _wifi_cache = result

        _wifi_cache_time = time.monotonic()

        cache_ttl = get_cache_ttl(result)

        # ==================================
        # RETURN FRESH RESULT
        # ==================================

        return build_response(
            result=result,
            cached=False,
            age=0.0,
            ttl=cache_ttl,
        )
