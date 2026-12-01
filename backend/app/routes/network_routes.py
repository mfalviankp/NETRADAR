import asyncio

from contextlib import asynccontextmanager

from fastapi import (
    APIRouter,
    WebSocket,
    WebSocketDisconnect
)

from app.collectors.wifi_collector import (
    get_wifi_information
)

from app.collectors.network_collector import (
    get_network_configuration
)

from app.services.telemetry_service import (
    telemetry_service
)


# ==========================================
# TELEMETRY LIFECYCLE
# ==========================================

@asynccontextmanager
async def lifespan(app):

    await telemetry_service.start()

    try:
        yield
    finally:
        await telemetry_service.stop()


router = APIRouter(
    prefix="/api/network",
    tags=["Network Intelligence"],
    lifespan=lifespan
)


# ==========================================
# WI-FI INFORMATION
# ==========================================

@router.get("/wifi")
def wifi_information():

    return get_wifi_information()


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
async def websocket_endpoint(websocket: WebSocket):

    allowed_origins = {
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:8000",
        "http://localhost:8000"
    }

    origin = websocket.headers.get("origin")

    if origin is not None and origin not in allowed_origins:

        await websocket.close(code=1008)
        return

    await websocket.accept()

    try:

        while True:

            await websocket.send_json(
                telemetry_service.get_snapshot()
            )

            await asyncio.sleep(1)

    except (WebSocketDisconnect, OSError):
        pass
