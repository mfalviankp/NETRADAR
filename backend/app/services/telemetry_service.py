import asyncio
import logging
import time

from datetime import datetime, timezone

from app.collectors.traffic_collector import TrafficCollector
from app.collectors.wifi_collector import get_wifi_information
from app.collectors.latency_collector import get_latency_information

from app.anomaly.engine import (
    anomaly_engine,
    collect_with_alerts,
)

from app.settings.service import (
    settings_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# DYNAMIC MONITORING CONFIGURATION
# ==========================================

async def get_monitoring_settings():

    settings = await asyncio.to_thread(
        settings_service.get_settings
    )

    return settings.monitoring


# ==========================================
# TIMESTAMP UTILITY
# ==========================================

def utc_now():
    return datetime.now(timezone.utc).isoformat()


# ==========================================
# TELEMETRY SERVICE
# ==========================================

class TelemetryService:

    def __init__(self):

        self.traffic_collector = TrafficCollector()

        self.traffic = {
            "status": "initializing"
        }

        self.latency = {
            "status": "initializing"
        }

        self.wifi = {}

        self.tasks = []

        self.stop_event = asyncio.Event()

        self.interface = None

        self.network_identity = None

        self.last_wifi_check = float("-inf")


    # ======================================
    # SERVICE STARTUP
    # ======================================

    async def start(self):

        if self.tasks:
            return

        self.stop_event = asyncio.Event()

        if self.interface:
            self.traffic_collector.reset(
                self.interface
            )

        self.interface = None
        self.network_identity = None

        self.wifi = {}

        self.traffic = {
            "status": "initializing"
        }

        self.latency = {
            "status": "initializing"
        }

        self.last_wifi_check = float("-inf")

        monitoring = await get_monitoring_settings()

        self.tasks = [

            asyncio.create_task(
                self.traffic_loop(),
                name="netradar-traffic"
            ),

            asyncio.create_task(
                self.latency_loop(),
                name="netradar-latency"
            ),

        ]

        logger.info(
            "NETRADAR telemetry service started"
        )

        logger.info(
            "Monitoring intervals: "
            "traffic=%ss, wifi=%ss, latency=%ss",
            monitoring.traffic_interval_seconds,
            monitoring.wifi_interval_seconds,
            monitoring.latency_interval_seconds,
        )


    # ======================================
    # GRACEFUL SERVICE SHUTDOWN
    # ======================================

    async def stop(self):

        if not self.tasks:
            return

        logger.info(
            "Stopping NETRADAR telemetry tasks..."
        )

        self.stop_event.set()

        results = await asyncio.gather(
            *self.tasks,
            return_exceptions=True
        )

        for result in results:

            if isinstance(result, Exception):

                logger.error(
                    "Telemetry task stopped with error: %s",
                    type(result).__name__
                )

        self.tasks.clear()

        logger.info(
            "NETRADAR telemetry service stopped"
        )


    # ======================================
    # INTERRUPTIBLE DELAY
    # ======================================

    async def wait_interval(self, seconds):

        if self.stop_event.is_set():
            return

        try:

            await asyncio.wait_for(
                self.stop_event.wait(),
                timeout=seconds
            )

        except asyncio.TimeoutError:
            pass


    # ======================================
    # NETWORK IDENTITY
    # ======================================

    def get_network_identity(self):

        if self.wifi.get("connected") is not True:
            return None

        interface = self.wifi.get("interface")
        ssid = self.wifi.get("ssid")
        bssid = self.wifi.get("bssid")

        if not interface:
            return None

        return (

            interface,

            ssid,

            bssid.strip().lower()
            if isinstance(bssid, str)
            else None,

        )


    # ======================================
    # SAFE ANOMALY FAILURE REPORTING
    # ======================================

    def report_unavailable(
        self,
        source,
        data,
        generation=None
    ):

        try:

            anomaly_engine.observe(
                source=source,
                data=data,
                generation=generation
            )

        except Exception:

            logger.exception(
                "Unable to report unavailable anomaly source: %s",
                source
            )


    # ======================================
    # DYNAMIC WIFI COLLECTION
    # ======================================

    async def update_wifi(self):

        if self.stop_event.is_set():
            return

        monitoring = await get_monitoring_settings()

        wifi_interval = (
            monitoring.wifi_interval_seconds
        )

        if (
            time.monotonic() - self.last_wifi_check
            < wifi_interval
        ):
            return

        if self.stop_event.is_set():
            return

        try:

            result = await asyncio.to_thread(

                collect_with_alerts,

                "wifi",

                get_wifi_information

            )

            if not isinstance(result, dict):

                raise ValueError(
                    "Invalid Wi-Fi collector response"
                )

            self.wifi = result

        except asyncio.CancelledError:
            raise

        except Exception:

            logger.exception(
                "Wi-Fi collection failed"
            )

            self.wifi = {

                "status": "unavailable",

                "connected": None,

                "interface": None,

                "timestamp": utc_now(),

            }

            self.report_unavailable(
                "wifi",
                self.wifi
            )

        finally:

            self.last_wifi_check = time.monotonic()


    # ======================================
    # SHARED WIFI CACHE
    # ======================================

    def get_wifi_snapshot(self):

        if not self.wifi:
            return None

        return dict(self.wifi)


    # ======================================
    # DYNAMIC TRAFFIC COLLECTION LOOP
    # ======================================

    async def traffic_loop(self):

        while not self.stop_event.is_set():

            generation = None

            try:

                await self.update_wifi()

                if self.stop_event.is_set():
                    break

                connected = self.wifi.get(
                    "connected"
                )

                interface = (

                    self.wifi.get("interface")

                    if connected is True

                    else None

                )

                current_identity = (
                    self.get_network_identity()
                )


                # Reset counters when the
                # observed network changes.

                if (

                    interface != self.interface

                    or current_identity
                    != self.network_identity

                ):

                    if self.interface:

                        self.traffic_collector.reset(
                            self.interface
                        )

                    self.interface = interface

                    self.network_identity = (
                        current_identity
                    )

                    # Discard previous latency cache.

                    self.latency = {
                        "status": "initializing",
                        "timestamp": utc_now()
                    }

                    logger.info(
                        "Network session changed; "
                        "telemetry counters reset"
                    )


                generation = (
                    anomaly_engine.generation()
                )


                # Collect traffic.

                if interface:

                    self.traffic = await asyncio.to_thread(

                        collect_with_alerts,

                        "traffic",

                        self.traffic_collector.collect,

                        interface

                    )

                else:

                    self.traffic = {

                        "status": (

                            "disconnected"

                            if connected is False

                            else "unavailable"

                        ),

                        "interface": None,

                        "timestamp": utc_now(),

                    }

                    self.report_unavailable(

                        "traffic",

                        self.traffic,

                        generation

                    )

            except asyncio.CancelledError:
                raise

            except Exception:

                logger.exception(
                    "Traffic collection failed"
                )

                if self.interface:

                    self.traffic_collector.reset(
                        self.interface
                    )

                self.traffic = {

                    "status": "unavailable",

                    "error": "Traffic collection failed",

                    "timestamp": utc_now(),

                }

                self.report_unavailable(

                    "traffic",

                    self.traffic,

                    generation

                )


            # Read the latest monitoring configuration.

            if self.stop_event.is_set():
                break

            monitoring = await get_monitoring_settings()

            await self.wait_interval(
                monitoring.traffic_interval_seconds
            )


    # ======================================
    # DYNAMIC LATENCY COLLECTION LOOP
    # ======================================

    async def latency_loop(self):

        while not self.stop_event.is_set():

            generation = (
                anomaly_engine.generation()
            )

            try:

                result = await asyncio.to_thread(

                    collect_with_alerts,

                    "latency",

                    get_latency_information

                )

                # Prevent outdated measurements
                # from replacing the current cache.

                if generation == anomaly_engine.generation():

                    self.latency = result

                else:

                    logger.debug(
                        "Discarded outdated latency sample"
                    )

            except asyncio.CancelledError:
                raise

            except Exception:

                logger.exception(
                    "Latency collection failed"
                )

                unavailable = {

                    "status": "unavailable",

                    "error": "Latency collection failed",

                    "timestamp": utc_now(),

                }

                if generation == anomaly_engine.generation():

                    self.latency = unavailable

                self.report_unavailable(

                    "latency",

                    unavailable,

                    generation

                )


            # Read the latest monitoring configuration.

            if self.stop_event.is_set():
                break

            monitoring = await get_monitoring_settings()

            await self.wait_interval(
                monitoring.latency_interval_seconds
            )


    # ======================================
    # TELEMETRY SNAPSHOT
    # ======================================

    def get_snapshot(self):

        return {

            "type": "telemetry",

            "traffic": self.traffic,

            "latency": self.latency,

            "timestamp": utc_now(),

        }


# ==========================================
# SHARED TELEMETRY SERVICE INSTANCE
# ==========================================

telemetry_service = TelemetryService()
