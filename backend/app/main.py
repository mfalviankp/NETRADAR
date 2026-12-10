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

from app.routes.history_routes import (
    router as history_router
)

from app.services.telemetry_service import (
    telemetry_service
)

from app.history.storage_service import (
    history_storage
)

from app.security.config import (
    FRONTEND_ORIGINS,
)

from app.security.middleware import (
    LocalSecurityMiddleware,
)
from app.routes.settings_routes import (
    router as settings_router
)
from app.settings.service import (
    settings_service,
)

# ==========================================
# APPLICATION CONFIGURATION
# ==========================================

APP_NAME = "NETRADAR"

APP_VERSION = "1.0.0"

logger = logging.getLogger("uvicorn.error")


# ==========================================
# APPLICATION LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info(
        "Starting NETRADAR backend..."
    )

    await asyncio.to_thread(settings_service.initialize)

    logger.info("NETRADAR application settings loaded.")

    await asyncio.to_thread(
        history_storage.start
    )

    try:

        await telemetry_service.start()

        logger.info(
            "NETRADAR telemetry service started."
        )

        logger.info(
            "NETRADAR local security policy enabled."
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

            await telemetry_service.stop()

            logger.info(
                "NETRADAR telemetry service stopped."
            )

        finally:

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

    allow_origins=list(
        FRONTEND_ORIGINS
    ),

    allow_credentials=False,

    allow_methods=[
        "GET",
        "POST",
        "OPTIONS",
    ],

    allow_headers=[
        "Content-Type",
        "Accept",
        "X-Network-Identity",
        "X-NETRADAR-Diagnostics",
        "X-NETRADAR-Anomaly",
        "X-NETRADAR-Settings",
    ],

    expose_headers=[
        "Content-Disposition",
        "Retry-After",
    ],

)


# ==========================================
# GLOBAL SECURITY MIDDLEWARE
# ==========================================

# Registered after CORS so that the local
# access policy runs before CORS handling.

app.add_middleware(
    LocalSecurityMiddleware
)


# ==========================================
# API ROUTERS
# ==========================================

app.include_router(network_router)

app.include_router(analyzer_router)

app.include_router(diagnostics_router)

app.include_router(anomaly_router)

app.include_router(history_router)

app.include_router(settings_router)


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
