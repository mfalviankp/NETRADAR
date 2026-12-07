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


logger = logging.getLogger(__name__)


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

        self.tasks = []

        self.interface = None

        self.wifi = {}

        self.network_identity = None

        self.last_wifi_check = float("-inf")


    # ======================================
    # SERVICE STARTUP
    # ======================================

    async def start(self):

        if self.tasks:

            return

        self.tasks = [

            asyncio.create_task(
                self.traffic_loop()
            ),

            asyncio.create_task(
                self.latency_loop()
            ),
        ]

        logger.info(
            "NETRADAR telemetry service started"
        )


    # ======================================
    # SERVICE SHUTDOWN
    # ======================================

    async def stop(self):

        for task in self.tasks:

            task.cancel()

        await asyncio.gather(

            *self.tasks,

            return_exceptions=True
        )

        self.tasks.clear()

        logger.info(
            "NETRADAR telemetry service stopped"
        )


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
        generation=None,
    ):

        try:

            anomaly_engine.observe(

                source=source,

                data=data,

                generation=generation,
            )

        except Exception:

            logger.exception(
                "Unable to report unavailable anomaly source: %s",
                source,
            )


    # ======================================
    # WIFI COLLECTION
    # ======================================

    async def update_wifi(self):

        if (
            time.monotonic()
            - self.last_wifi_check
            < 5
        ):

            return

        try:

            self.wifi = await asyncio.to_thread(

                collect_with_alerts,

                "wifi",

                get_wifi_information,
            )

            if not isinstance(self.wifi, dict):

                raise ValueError(
                    "Invalid Wi-Fi collector response"
                )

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

                self.wifi,
            )

        finally:

            self.last_wifi_check = (
                time.monotonic()
            )


    # ======================================
    # TRAFFIC COLLECTION LOOP
    # ======================================

    async def traffic_loop(self):

        while True:

            generation = None

            try:

                # Check Wi-Fi every five seconds.

                await self.update_wifi()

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


                # Reset traffic counters when
                # the observed network changes.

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

                    logger.info(
                        "Network session changed; "
                        "traffic counters reset"
                    )


                # Capture the current anomaly
                # network generation.

                generation = (
                    anomaly_engine.generation()
                )


                # Collect traffic and forward
                # the new sample to anomaly engine.

                if interface:

                    self.traffic = await asyncio.to_thread(

                        collect_with_alerts,

                        "traffic",

                        self.traffic_collector.collect,

                        interface,
                    )


                # Handle disconnected or
                # unavailable Wi-Fi.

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

                        generation,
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

                    generation,
                )


            # Preserve existing traffic interval.

            await asyncio.sleep(1)


    # ======================================
    # LATENCY COLLECTION LOOP
    # ======================================

    async def latency_loop(self):

        while True:

            generation = (
                anomaly_engine.generation()
            )

            try:

                # Reuse existing latency collector.
                # Every new measurement is forwarded
                # to the anomaly detection engine.

                self.latency = await asyncio.to_thread(

                    collect_with_alerts,

                    "latency",

                    get_latency_information,
                )


            except asyncio.CancelledError:

                raise


            except Exception:

                logger.exception(
                    "Latency collection failed"
                )

                self.latency = {

                    "status": "unavailable",

                    "error": "Latency collection failed",

                    "timestamp": utc_now(),
                }

                self.report_unavailable(

                    "latency",

                    self.latency,

                    generation,
                )


            # Preserve existing latency interval.

            await asyncio.sleep(10)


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
