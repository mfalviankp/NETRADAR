import asyncio

from fastapi import (
    APIRouter,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
)

from app.collectors.network_collector import (
    get_network_configuration
)

from app.services.telemetry_service import (
    telemetry_service
)


# ==========================================
# NETWORK ROUTER
# ==========================================

router = APIRouter(

    prefix="/api/network",

    tags=["Network Intelligence"]

)


# ==========================================
# WEBSOCKET CONFIGURATION
# ==========================================

WEBSOCKET_INTERVAL = 1.0

ALLOWED_ORIGINS = {

    "http://127.0.0.1:5173",

    "http://localhost:5173",

    "http://127.0.0.1:8000",

    "http://localhost:8000",

}


# ==========================================
# WI-FI INFORMATION
# SHARED TELEMETRY CACHE
# ==========================================

@router.get("/wifi")
async def wifi_information():

    snapshot = (
        telemetry_service.get_wifi_snapshot()
    )

    if snapshot is None:

        raise HTTPException(

            status_code=503,

            detail="Wi-Fi telemetry is initializing"

        )

    return snapshot


# ==========================================
# NETWORK CONFIGURATION
# ==========================================

@router.get("/configuration")
def network_configuration():

    return get_network_configuration()


# ==========================================
# TRAFFIC MONITORING
# ==========================================

@router.get("/traffic")
async def network_traffic():

    return telemetry_service.traffic


# ==========================================
# LATENCY MONITORING
# ==========================================

@router.get("/latency")
async def network_latency():

    return telemetry_service.latency


# ==========================================
# COMBINED TELEMETRY
# ==========================================

@router.get("/telemetry")
async def network_telemetry():

    return telemetry_service.get_snapshot()


# ==========================================
# REAL-TIME WEBSOCKET
# ==========================================

@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket
):

    origin = websocket.headers.get(
        "origin"
    )

    if (
        origin is not None
        and origin not in ALLOWED_ORIGINS
    ):

        await websocket.close(
            code=1008
        )

        return

    await websocket.accept()

    try:

        while True:

            await websocket.send_json(

                telemetry_service.get_snapshot()

            )

            await asyncio.sleep(
                WEBSOCKET_INTERVAL
            )

    except (WebSocketDisconnect, OSError):

        pass

    except asyncio.CancelledError:

        raise
