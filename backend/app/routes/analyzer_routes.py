import json
import time

from dataclasses import dataclass, field
from threading import Lock
from urllib.parse import unquote

from fastapi import (
    APIRouter,
    Header,
    HTTPException,
    Response,
)

from app.collectors.wifi_scanner import (
    scan_wifi_networks,
    error_response as wifi_error_response,
)

from app.collectors.device_discovery import (
    discover_network_devices,
)

from app.collectors.network_identity import (
    get_network_identity,
)


# ==========================================
# ROUTER CONFIGURATION
# ==========================================

router = APIRouter(
    prefix="/api/analyzer",
    tags=["Network Analyzer"],
)


# ==========================================
# CACHE CONFIGURATION
# ==========================================

WIFI_CACHE_TTL = 15
DEVICE_CACHE_TTL = 30
ERROR_CACHE_TTL = 5


# ==========================================
# NETWORK-AWARE CACHE
# ==========================================

@dataclass
class NetworkCache:

    result: dict | None = None

    identity: tuple | None = None

    collected_at: float = 0.0

    lock: Lock = field(default_factory=Lock)

    def clear(self):

        self.result = None
        self.identity = None
        self.collected_at = 0.0

    def save(self, result, identity):

        self.result = result
        self.identity = identity
        self.collected_at = time.monotonic()


wifi_cache = NetworkCache()

device_cache = NetworkCache()


# ==========================================
# CACHE UTILITIES
# ==========================================

def get_cache_ttl(result, success_ttl):

    if result.get("status") in (
        "success",
        "partial",
    ):
        return success_ttl

    return ERROR_CACHE_TTL


def build_response(result, cached, age, ttl):

    return {
        **result,

        "cache": {
            "cached": cached,

            "age_seconds": round(age, 2),

            "ttl_seconds": ttl,

            "remaining_seconds": round(
                max(0, ttl - age),
                2,
            ),
        },
    }


def read_cache(cache, identity, success_ttl):

    # Reject unknown network identities.

    if identity is None:

        cache.clear()

        return None

    # Invalidate cache on network change.

    if cache.identity != identity:

        cache.clear()

        return None

    if cache.result is None:
        return None

    age = time.monotonic() - cache.collected_at

    ttl = get_cache_ttl(
        cache.result,
        success_ttl,
    )

    if age >= ttl:

        cache.clear()

        return None

    return build_response(
        cache.result,
        cached=True,
        age=age,
        ttl=ttl,
    )


# ==========================================
# EXPECTED NETWORK IDENTITY
# ==========================================

def parse_expected_identity(header):

    if not header:

        raise HTTPException(
            status_code=400,
            detail="Network identity header is required.",
            headers={"Cache-Control": "no-store"},
        )

    try:

        value = json.loads(
            unquote(header)
        )

        if (
            not isinstance(value, list)
            or len(value) != 3
            or not all(
                isinstance(item, str) and item
                for item in value
            )
        ):

            raise ValueError(
                "Invalid network identity."
            )

        return tuple(value)

    except (ValueError, TypeError):

        raise HTTPException(
            status_code=400,
            detail="Invalid network identity header.",
            headers={"Cache-Control": "no-store"},
        )


def network_conflict(message):

    raise HTTPException(
        status_code=409,
        detail=message,
        headers={"Cache-Control": "no-store"},
    )


# ==========================================
# WIFI ANALYZER ENDPOINT
# ==========================================

@router.get(
    "/wifi",
    summary="Analyze nearby Wi-Fi networks",
)
def get_wifi_analyzer(response: Response):

    response.headers["Cache-Control"] = "no-store"

    with wifi_cache.lock:

        identity_before = get_network_identity()

        cached = read_cache(
            wifi_cache,
            identity_before,
            WIFI_CACHE_TTL,
        )

        if cached is not None:
            return cached

        # Collect nearby Wi-Fi observations.

        result = scan_wifi_networks()

        identity_after = get_network_identity()

        # Discard results when the observed identity changes.

        if identity_before != identity_after:

            wifi_cache.clear()

            return build_response(
                wifi_error_response(
                    "Network changed during Wi-Fi collection."
                ),
                cached=False,
                age=0.0,
                ttl=0,
            )

        # Allow Wi-Fi scanning while disconnected,
        # but do not cache observations.

        if identity_after is None:

            wifi_cache.clear()

            return build_response(
                result,
                cached=False,
                age=0.0,
                ttl=0,
            )

        wifi_cache.save(
            result,
            identity_after,
        )

        return build_response(
            result,
            cached=False,
            age=0.0,
            ttl=get_cache_ttl(
                result,
                WIFI_CACHE_TTL,
            ),
        )


# ==========================================
# DEVICE DISCOVERY ENDPOINT
# ==========================================

@router.get(
    "/devices",
    summary="Retrieve local network inventory",
)
def get_network_devices(

    response: Response,

    expected_network: str | None = Header(
        default=None,
        alias="X-Network-Identity",
    ),

):

    response.headers["Cache-Control"] = "no-store"

    expected_identity = parse_expected_identity(
        expected_network
    )

    with device_cache.lock:

        identity_before = get_network_identity()

        # Clear stale cache.

        if device_cache.identity != identity_before:

            device_cache.clear()

        # Validate the network-bound discovery request.

        if (
            identity_before is None
            or identity_before != expected_identity
        ):

            network_conflict(
                "Network identity changed or is unavailable. "
                "Restart authorized discovery."
            )

        cached = read_cache(
            device_cache,
            identity_before,
            DEVICE_CACHE_TTL,
        )

        if cached is not None:
            return cached

        # Collect the local neighbor inventory.

        result = discover_network_devices()

        identity_after = get_network_identity()

        # Verify identity again after collection.

        if identity_after != expected_identity:

            device_cache.clear()

            network_conflict(
                "Network changed during device collection. "
                "Results discarded."
            )

        device_cache.save(
            result,
            identity_after,
        )

        return build_response(
            result,
            cached=False,
            age=0.0,
            ttl=get_cache_ttl(
                result,
                DEVICE_CACHE_TTL,
            ),
        )
