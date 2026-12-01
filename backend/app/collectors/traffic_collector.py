import time
import psutil
from threading import Lock
from datetime import datetime, timezone


class TrafficCollector:

    def __init__(self):
        self.previous = {}
        self.previous_time = {}
        self.lock = Lock()

    def reset(self, interface):
        with self.lock:
            self.previous.pop(interface, None)
            self.previous_time.pop(interface, None)

    def collect(self, interface):
        with self.lock:
            return self._collect(interface)

    def _collect(self, interface):

        timestamp = datetime.now(timezone.utc).isoformat()

        counters = psutil.net_io_counters(
            pernic=True,
            nowrap=False
        )

        interfaces = psutil.net_if_stats()

        stats = interfaces.get(interface)
        current = counters.get(interface)

        # Validasi keberadaan interface
        if current is None or stats is None:

            self.previous.pop(interface, None)
            self.previous_time.pop(interface, None)

            return {
                "status": "unavailable",
                "interface": interface,
                "error": "Network interface not found",
                "timestamp": timestamp
            }

        # Validasi status interface
        if not stats.isup:

            self.previous.pop(interface, None)
            self.previous_time.pop(interface, None)

            return {
                "status": "disconnected",
                "interface": interface,
                "timestamp": timestamp
            }

        current_time = time.monotonic()

        previous = self.previous.get(interface)
        previous_time = self.previous_time.get(interface)

        download_mbps = None
        upload_mbps = None
        elapsed = None

        status = "initializing"

        # Perhitungan trafik jaringan
        if previous is not None and previous_time is not None:

            elapsed = current_time - previous_time

            received = (
                current.bytes_recv - previous.bytes_recv
            )

            sent = (
                current.bytes_sent - previous.bytes_sent
            )

            if elapsed > 0 and received >= 0 and sent >= 0:

                download_mbps = (
                    received * 8
                ) / (elapsed * 1_000_000)

                upload_mbps = (
                    sent * 8
                ) / (elapsed * 1_000_000)

                status = "success"

        # Simpan sampel untuk pengukuran selanjutnya
        self.previous[interface] = current
        self.previous_time[interface] = current_time

        return {
            "status": status,
            "interface": interface,

            "download_mbps": (
                round(download_mbps, 3)
                if download_mbps is not None
                else None
            ),

            "upload_mbps": (
                round(upload_mbps, 3)
                if upload_mbps is not None
                else None
            ),

            "bytes_received": current.bytes_recv,
            "bytes_sent": current.bytes_sent,

            "total_received_mb": round(
                current.bytes_recv / 1_000_000, 2
            ),

            "total_sent_mb": round(
                current.bytes_sent / 1_000_000, 2
            ),

            "total_usage_mb": round(
                (
                    current.bytes_recv +
                    current.bytes_sent
                ) / 1_000_000, 2
            ),

            "packets_received": current.packets_recv,
            "packets_sent": current.packets_sent,

            "errors_in": current.errin,
            "errors_out": current.errout,

            "dropped_in": current.dropin,
            "dropped_out": current.dropout,

            "sampling_interval": (
                round(elapsed, 3)
                if elapsed is not None
                else None
            ),

            "timestamp": timestamp
        }
