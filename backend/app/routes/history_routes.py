import logging
import sqlite3

from pydantic import BaseModel, ConfigDict
from app.routes.settings_routes import require_settings_header

from typing import Literal
from fastapi.responses import (
    StreamingResponse,
)

from starlette.background import BackgroundTask

from app.history.reporting import (
    build_report,
    create_csv,
    create_pdf,
)

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
    Response,
)

from app.history.database import (
    get_database_status,
)

from app.history.storage_service import (
    history_storage,
)

from app.history.analytics import (
    history_analytics,
    resolve_time_range,
    TimeRange,
)


logger = logging.getLogger(__name__)


# ==========================================
# LOCAL ACCESS POLICY
# ==========================================

ALLOWED_CLIENTS = {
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


def require_local_access(
    request: Request,
    response: Response,
):

    if (
        request.client is None
        or request.client.host
        not in ALLOWED_CLIENTS
    ):

        raise HTTPException(
            status_code=403,
            detail="History API is restricted to local access.",
        )

    host = request.headers.get(
        "host", ""
    ).lower()

    if host not in ALLOWED_HOSTS:

        raise HTTPException(
            status_code=403,
            detail="Invalid request host.",
        )

    origin = request.headers.get(
        "origin"
    )

    if (
        origin is not None
        and origin not in ALLOWED_ORIGINS
    ):

        raise HTTPException(
            status_code=403,
            detail="Invalid request origin.",
        )

    response.headers[
        "Cache-Control"
    ] = "no-store"


# ==========================================
# ROUTER CONFIGURATION
# ==========================================

router = APIRouter(

    prefix="/api/history",

    tags=["Historical Data"],

    dependencies=[
        Depends(require_local_access)
    ],
)


# ==========================================
# QUERY TYPES
# ==========================================

HistoryMode = Literal[
    "raw",
    "bucket",
]

AlertSeverity = Literal[
    "warning",
    "critical",
    "info",
]

AlertKind = Literal[
    "opened",
    "escalated",
    "acknowledged",
    "recovered",
    "closed",
]


# ==========================================
# TIME RANGE VALIDATION
# ==========================================

def get_time_range(

    start: str | None = Query(
        default=None,
        description="Start timestamp in ISO 8601 with timezone",
    ),

    end: str | None = Query(
        default=None,
        description="End timestamp in ISO 8601 with timezone",
    ),
):

    try:

        return resolve_time_range(
            start=start,
            end=end,
        )

    except (ValueError, OverflowError) as exc:

        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc


# ==========================================
# SERIES QUERY PARAMETERS
# ==========================================

def get_series_options(

    mode: HistoryMode = Query(
        default="bucket",
    ),

    max_points: int = Query(
        default=300,
        ge=10,
        le=1000,
    ),

    limit: int = Query(
        default=500,
        ge=1,
        le=1000,
    ),

    offset: int = Query(
        default=0,
        ge=0,
        le=1000000,
    ),
):

    return {

        "mode": mode,

        "max_points": max_points,

        "limit": limit,

        "offset": offset,
    }


# ==========================================
# DATABASE ERROR HANDLING
# ==========================================

def execute_history_query(
    operation,
    *args,
    **kwargs,
):

    try:

        return operation(
            *args,
            **kwargs,
        )

    except sqlite3.Error as exc:

        logger.exception(
            "Historical database query failed."
        )

        raise HTTPException(
            status_code=503,
            detail="Historical database is temporarily unavailable.",
        ) from exc


# ==========================================
# COMMON TELEMETRY HANDLER
# ==========================================

def get_series(
    source,
    window,
    options,
):

    if options["mode"] == "raw":

        return execute_history_query(

            history_analytics.get_raw_samples,

            source=source,

            window=window,

            limit=options["limit"],

            offset=options["offset"],
        )

    return execute_history_query(

        history_analytics.get_bucketed_samples,

        source=source,

        window=window,

        max_points=options["max_points"],
    )


# ==========================================
# DATABASE STATUS ENDPOINT
# ==========================================

@router.get("/status")
def history_status():

    database = execute_history_query(
        get_database_status, history_storage.path
    )

    storage = history_storage.status()

    if database["status"] == "ready":

        counts = execute_history_query(
            history_storage.repository.counts
        )

    else:

        counts = None

    ready = (

        database["status"] == "ready"

        and storage["status"] == "running"
    )

    return {

        "status": (
            "ready"
            if ready
            else "degraded"
        ),

        "database": database,

        "storage": storage,

        "records": counts,
    }


# ==========================================
# TRAFFIC HISTORY
# ==========================================

class HistoryMaintenanceConfirmation(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    confirmed: Literal[True]


@router.post("/cleanup", dependencies=[Depends(require_settings_header)])
def cleanup_history(payload: HistoryMaintenanceConfirmation):
    return {"deleted_records": execute_history_query(history_storage.apply_retention)}


@router.post("/clear", dependencies=[Depends(require_settings_header)])
def clear_history(payload: HistoryMaintenanceConfirmation):
    return execute_history_query(history_storage.clear_history)


@router.get("/traffic")
def traffic_history(

    window: TimeRange = Depends(
        get_time_range
    ),

    options: dict = Depends(
        get_series_options
    ),
):

    return get_series(

        source="traffic",

        window=window,

        options=options,
    )


# ==========================================
# LATENCY HISTORY
# ==========================================

@router.get("/latency")
def latency_history(

    window: TimeRange = Depends(
        get_time_range
    ),

    options: dict = Depends(
        get_series_options
    ),
):

    return get_series(

        source="latency",

        window=window,

        options=options,
    )


# ==========================================
# WIFI HISTORY
# ==========================================

@router.get("/wifi")
def wifi_history(

    window: TimeRange = Depends(
        get_time_range
    ),

    options: dict = Depends(
        get_series_options
    ),
):

    return get_series(

        source="wifi",

        window=window,

        options=options,
    )


# ==========================================
# ALERT EVENT HISTORY
# ==========================================

@router.get("/alerts")
def alert_history(

    window: TimeRange = Depends(
        get_time_range
    ),

    severity: AlertSeverity | None = Query(
        default=None,
    ),

    kind: AlertKind | None = Query(
        default=None,
    ),

    limit: int = Query(
        default=100,
        ge=1,
        le=1000,
    ),

    offset: int = Query(
        default=0,
        ge=0,
        le=1000000,
    ),
):

    return execute_history_query(

        history_analytics.get_alerts,

        window=window,

        severity=severity,

        kind=kind,

        limit=limit,

        offset=offset,
    )


# ==========================================
# NETWORK PERFORMANCE SUMMARY
# ==========================================

@router.get("/summary")
def history_summary(

    window: TimeRange = Depends(
        get_time_range
    ),
):

    return execute_history_query(

        history_analytics.get_summary,

        window=window,
    )
# ==========================================
# NETWORK PERFORMANCE REPORT
# ==========================================

@router.get("/report")
def network_performance_report(

    window: TimeRange = Depends(
        get_time_range
    ),
):

    return execute_history_query(

        build_report,

        window=window,
    )


# ==========================================
# EXPORT DATASET TYPES
# ==========================================

ExportDataset = Literal[
    "traffic",
    "latency",
    "wifi",
    "alerts",
    "summary",
]


def export_filename(
    window,
    dataset,
    extension,
):

    start = window.start.strftime(
        "%Y%m%dT%H%M%SZ"
    )

    end = window.end.strftime(
        "%Y%m%dT%H%M%SZ"
    )

    return (
        f"netradar-{dataset}-"
        f"{start}-{end}.{extension}"
    )


# ==========================================
# FILE STREAMING
# ==========================================

def stream_export(file):

    try:

        while True:

            chunk = file.read(
                64 * 1024
            )

            if not chunk:
                break

            yield chunk

    finally:

        file.close()


# ==========================================
# EXPORT HISTORICAL CSV
# ==========================================

@router.get("/export/csv")
def export_csv(

    window: TimeRange = Depends(
        get_time_range
    ),

    dataset: ExportDataset = Query(
        default="traffic"
    ),
):

    file = execute_history_query(

        create_csv,

        window=window,

        dataset=dataset,
    )

    filename = export_filename(

        window,

        dataset,

        "csv",
    )

    return StreamingResponse(

        stream_export(file),

        media_type="text/csv; charset=utf-8",

        headers={

            "Content-Disposition": (
                f'attachment; filename="{filename}"'
            ),

            "Cache-Control": "no-store",

            "X-Content-Type-Options": "nosniff",
        },

        background=BackgroundTask(
            file.close
        ),
    )


# ==========================================
# EXPORT NETWORK PERFORMANCE PDF
# ==========================================

@router.get("/export/pdf")
def export_pdf(

    window: TimeRange = Depends(
        get_time_range
    ),
):

    content = execute_history_query(

        create_pdf,

        window=window,
    )

    filename = export_filename(

        window,

        "performance-report",

        "pdf",
    )

    return Response(

        content=content,

        media_type="application/pdf",

        headers={

            "Content-Disposition": (
                f'attachment; filename="{filename}"'
            ),

            "Cache-Control": "no-store",

            "X-Content-Type-Options": "nosniff",
        },
    )
