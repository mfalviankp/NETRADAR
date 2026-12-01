import asyncio
import logging
import time

from datetime import datetime, timezone

from app.collectors.traffic_collector import TrafficCollector
from app.collectors.wifi_collector import get_wifi_information
from app.collectors.latency_collector import get_latency_information


logger = logging.getLogger(__name__)


def utc_now():
    return datetime.now(timezone.utc).isoformat()


class TelemetryService:

    def __init__(self):

        self.traffic_collector = TrafficCollector()

        self.traffic = {"status": "initializing"}
        self.latency = {"status": "initializing"}

        self.tasks = []

        self.interface = None
        self.wifi = {}

        self.last_wifi_check = float("-inf")

    async def start(self):

        if self.tasks:
            return

        self.tasks = [
            asyncio.create_task(self.traffic_loop()),
            asyncio.create_task(self.latency_loop())
        ]

    async def stop(self):

        for task in self.tasks:
            task.cancel()

        await asyncio.gather(
            *self.tasks,
            return_exceptions=True
        )

        self.tasks.clear()

    async def traffic_loop(self):

        while True:

            try:

                # Periksa koneksi Wi-Fi setiap 5 detik
                if time.monotonic() - self.last_wifi_check >= 5:

                    self.wifi = await asyncio.to_thread(
                        get_wifi_information
                    )

                    self.last_wifi_check = time.monotonic()

                connected = self.wifi.get("connected")

                interface = (
                    self.wifi.get("interface")
                    if connected is True
                    else None
                )

                # Reset baseline saat interface berubah
                if interface != self.interface:

                    if self.interface:
                        self.traffic_collector.reset(
                            self.interface
                        )

                    self.interface = interface

                if interface:

                    self.traffic = await asyncio.to_thread(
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
                        "timestamp": utc_now()
                    }

            except asyncio.CancelledError:
                raise

            except Exception:

                logger.exception("Traffic collection failed")

                if self.interface:
                    self.traffic_collector.reset(
                        self.interface
                    )

                self.traffic = {
                    "status": "unavailable",
                    "error": "Traffic collection failed",
                    "timestamp": utc_now()
                }

            await asyncio.sleep(1)

    async def latency_loop(self):

        while True:

            try:

                self.latency = await asyncio.to_thread(
                    get_latency_information
                )

            except asyncio.CancelledError:
                raise

            except Exception:

                logger.exception("Latency collection failed")

                self.latency = {
                    "status": "unavailable",
                    "error": "Latency collection failed",
                    "timestamp": utc_now()
                }

            await asyncio.sleep(10)

    def get_snapshot(self):

        return {
            "type": "telemetry",
            "traffic": self.traffic,
            "latency": self.latency,
            "timestamp": utc_now()
        }


telemetry_service = TelemetryService()
