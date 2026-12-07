import asyncio

from uuid import UUID

from fastapi import (
    APIRouter,
    HTTPException,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)

from app.anomaly.engine import anomaly_engine


router = APIRouter(

    prefix="/api/anomalies",

    tags=["Anomaly Detection"],
)


LOCAL_CLIENTS = {

    "127.0.0.1",

    "::1",
}

ALLOWED_HOSTS = {

    "127.0.0.1:8000",

    "localhost:8000",

    "[::1]:8000",
}

ALLOWED_ORIGINS = {

    "http://127.0.0.1:5173",

    "http://localhost:5173",

    "http://127.0.0.1:8000",

    "http://localhost:8000",
}


# ==========================================
# LOCAL ACCESS POLICY
# ==========================================

def is_local_access(client, headers):

    if client is None:

        return False

    if client.host not in LOCAL_CLIENTS:

        return False

    if headers.get("host") not in ALLOWED_HOSTS:

        return False

    origin = headers.get("origin")

    if (
        origin is not None
        and origin not in ALLOWED_ORIGINS
    ):

        return False

    return True


def verify_local(request: Request):

    if not is_local_access(
        request.client,
        request.headers,
    ):

        raise HTTPException(

            status_code=403,

            detail="Local access only.",
        )


# ==========================================
# ANOMALY SNAPSHOT API
# ==========================================

@router.get("")
def get_anomaly_snapshot(
    request: Request,
    response: Response,
):

    verify_local(request)

    response.headers[
        "Cache-Control"
    ] = "no-store"

    return anomaly_engine.snapshot()


# ==========================================
# ACKNOWLEDGE ACTIVE ALERT
# ==========================================

@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: UUID,
    request: Request,
    response: Response,
):

    verify_local(request)

    if (
        request.headers.get(
            "X-NETRADAR-Anomaly"
        ) != "1"
    ):

        raise HTTPException(

            status_code=403,

            detail="Missing alert action header.",
        )

    result = anomaly_engine.acknowledge(
        str(alert_id)
    )

    if result is None:

        raise HTTPException(

            status_code=404,

            detail="Active alert not found.",
        )

    response.headers[
        "Cache-Control"
    ] = "no-store"

    return result


# ==========================================
# REAL-TIME ANOMALY WEBSOCKET
# ==========================================

@router.websocket("/ws")
async def anomaly_websocket(
    websocket: WebSocket,
):

    if not is_local_access(

        websocket.client,

        websocket.headers,
    ):

        await websocket.close(
            code=1008
        )

        return

    await websocket.accept()

    try:

        while True:

            await websocket.send_json({

                "type": "anomaly_snapshot",

                "data": anomaly_engine.snapshot(),
            })

            await asyncio.sleep(2)

    except (
        WebSocketDisconnect,
        RuntimeError,
        OSError,
    ):

        return
