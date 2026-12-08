import asyncio
import psutil
import platform
import socket
import logging

from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.network_routes import (
    router as network_router
)

from app.routes.analyzer_routes import (
    router as analyzer_router
)

from app.routes.diagnostics_routes import (
    router as diagnostics_router
)

from app.routes.anomaly_routes import (
    router as anomaly_router
)

from app.services.telemetry_service import (
    telemetry_service
)

from app.history.storage_service import (
    history_storage
)
from app.routes.history_routes import (
    router as history_router
)

# ==========================================
# APPLICATION CONFIGURATION
# ==========================================

APP_NAME = "NETRADAR"

APP_VERSION = "0.8.0-dev"

logger = logging.getLogger("uvicorn.error")


# ==========================================
# APPLICATION LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info(
        "Starting NETRADAR backend..."
    )

    # ======================================
    # INITIALIZE HISTORICAL STORAGE
    # ======================================

    await asyncio.to_thread(
        history_storage.start
    )

    logger.info(
        "NETRADAR history storage started."
    )

    try:

        # ==================================
        # START REAL-TIME TELEMETRY
        # ==================================

        await telemetry_service.start()

        logger.info(
            "NETRADAR telemetry service started."
        )

        logger.info(
            "NETRADAR backend is ready."
        )

        yield

    finally:

        logger.info(
            "Stopping NETRADAR backend..."
        )

        try:

            # Stop incoming telemetry first.

            await telemetry_service.stop()

            logger.info(
                "NETRADAR telemetry service stopped."
            )

        finally:

            # Drain pending database records
            # before stopping the history writer.

            await asyncio.to_thread(
                history_storage.stop
            )

            logger.info(
                "NETRADAR history storage stopped."
            )

        logger.info(
            "NETRADAR backend shutdown completed."
        )


# ==========================================
# FASTAPI APPLICATION
# ==========================================

app = FastAPI(

    title="NETRADAR API",

    description=(
        "Real-Time Network Intelligence, "
        "Network Monitoring, Diagnostics, "
        "Anomaly Detection & Historical Analytics"
    ),

    version=APP_VERSION,

    lifespan=lifespan,
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

app.add_middleware(

    CORSMiddleware,

    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],

    allow_credentials=False,

    allow_methods=["*"],

    allow_headers=["*"],
)


# ==========================================
# API ROUTERS
# ==========================================

app.include_router(network_router)

app.include_router(analyzer_router)

app.include_router(diagnostics_router)

app.include_router(anomaly_router)

app.include_router(history_router)


# ==========================================
# ROOT ENDPOINT
# ==========================================

@app.get("/")
def root():

    return {

        "application": APP_NAME,

        "version": APP_VERSION,

        "status": "running",

        "message": "Welcome to NETRADAR API",
    }


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/api/health")
def health_check():

    return {

        "status": "healthy",

        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),
    }


# ==========================================
# SYSTEM INFORMATION
# ==========================================

@app.get("/api/system")
def system_information():

    return {

        "hostname": socket.gethostname(),

        "operating_system": platform.system(),

        "os_version": platform.release(),

        "architecture": platform.machine(),

        "cpu_usage": psutil.cpu_percent(
            interval=0.1
        ),

        "memory_usage": (
            psutil.virtual_memory().percent
        ),
    }


# ==========================================
# NETWORK INTERFACES
# ==========================================

@app.get("/api/network/interfaces")
def network_interfaces():

    interfaces = psutil.net_if_addrs()

    statistics = psutil.net_if_stats()

    result = []

    for name, addresses in interfaces.items():

        stats = statistics.get(name)

        result.append({

            "interface": name,

            "is_up": (
                stats.isup
                if stats else None
            ),

            "speed_mbps": (
                stats.speed
                if stats else None
            ),

            "mtu": (
                stats.mtu
                if stats else None
            ),

            "addresses": [

                {

                    "family": address.family.name,

                    "address": address.address,

                    "netmask": address.netmask,
                }

                for address in addresses
            ],
        })

    return {
        "interfaces": result
    }
