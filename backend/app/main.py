from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import psutil
import platform
import socket
from datetime import datetime, timezone

from app.routes.network_routes import router as network_router
from app.routes.analyzer_routes import router as analyzer_router
from app.routes.diagnostics_routes import (
    router as diagnostics_router
)
from app.routes.anomaly_routes import (
    router as anomaly_router
)
app = FastAPI(
    title="NETRADAR API",
    description="Real-Time Wi-Fi Intelligence & Network Monitoring",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(network_router)
app.include_router(analyzer_router)
app.include_router(diagnostics_router)
app.include_router(anomaly_router)

@app.get("/")
def root():
    return {
        "application": "NETRADAR",
        "version": "0.1.0",
        "status": "running",
        "message": "Welcome to NETRADAR API"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }


@app.get("/api/system")
def system_information():
    return {
        "hostname": socket.gethostname(),
        "operating_system": platform.system(),
        "os_version": platform.release(),
        "architecture": platform.machine(),
        "cpu_usage": psutil.cpu_percent(interval=0.1),
        "memory_usage": psutil.virtual_memory().percent
    }


@app.get("/api/network/interfaces")
def network_interfaces():
    interfaces = psutil.net_if_addrs()
    statistics = psutil.net_if_stats()

    result = []

    for name, addresses in interfaces.items():
        stats = statistics.get(name)

        result.append({
            "interface": name,
            "is_up": stats.isup if stats else None,
            "speed_mbps": stats.speed if stats else None,
            "mtu": stats.mtu if stats else None,
            "addresses": [
                {
                    "family": address.family.name,
                    "address": address.address,
                    "netmask": address.netmask
                }
                for address in addresses
            ]
        })

    return {"interfaces": result}
