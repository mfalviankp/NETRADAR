import subprocess
import platform
from datetime import datetime, timezone


def parse_number(value):
    """Mengubah nilai numerik dari output Windows."""

    if value is None:
        return None

    try:
        return float(
            value.replace("%", "").replace(",", ".").strip()
        )
    except ValueError:
        return None


def parse_wifi_interfaces(output):
    """Mengubah output netsh menjadi daftar interface."""

    interfaces = []
    current = {}

    for line in output.splitlines():

        if ":" not in line:
            continue

        key, value = line.split(":", 1)

        key = key.strip().lower()
        value = value.strip()

        if key == "name":
            if current:
                interfaces.append(current)

            current = {"name": value}

        elif current:
            current[key] = value

    if current:
        interfaces.append(current)

    return interfaces


def get_wifi_information():
    """Mengambil informasi Wi-Fi aktual dari Windows."""

    timestamp = datetime.now(timezone.utc).isoformat()

    if platform.system() != "Windows":
        return {
            "status": "unavailable",
            "connected": None,
            "error": "Windows operating system required",
            "timestamp": timestamp
        }

    try:
        result = subprocess.run(
            ["netsh", "wlan", "show", "interfaces"],
            capture_output=True,
            text=True,
            encoding="oem",
            errors="replace",
            timeout=10,
            check=True
        )

        interfaces = parse_wifi_interfaces(result.stdout)

        if not interfaces:
            return {
                "status": "unavailable",
                "connected": None,
                "error": "Wireless interface information unavailable",
                "timestamp": timestamp
            }

        # Prioritaskan interface yang sedang terhubung
        data = next(
            (
                interface
                for interface in interfaces
                if interface.get("state", "").lower() == "connected"
            ),
            interfaces[0]
        )

        state = data.get("state", "unknown").lower()

        connected = (
            True if state == "connected"
            else False if state == "disconnected"
            else None
        )

        return {
            "status": state,
            "connected": connected,

            "interface": data.get("name"),
            "adapter": data.get("description"),
            "mac_address": data.get("physical address"),

            "ssid": data.get("ssid"),

            "bssid": (
                data.get("ap bssid")
                or data.get("bssid")
            ),

            "band": data.get("band"),

            "channel": parse_number(
                data.get("channel")
            ),

            "radio_type": data.get("radio type"),

            "network_type": data.get("network type"),

            "authentication": data.get("authentication"),

            "encryption": data.get("cipher"),

            "connection_mode": data.get("connection mode"),

            "receive_rate_mbps": parse_number(
                data.get("receive rate (mbps)")
            ),

            "transmit_rate_mbps": parse_number(
                data.get("transmit rate (mbps)")
            ),

            "signal_strength": parse_number(
                data.get("signal")
            ),

            "rssi_dbm": parse_number(
                data.get("rssi")
            ),

            "timestamp": timestamp
        }

    except subprocess.TimeoutExpired:
        return {
            "status": "unavailable",
            "connected": None,
            "error": "Wi-Fi collection timed out",
            "timestamp": timestamp
        }

    except (subprocess.CalledProcessError, OSError):
        return {
            "status": "unavailable",
            "connected": None,
            "error": "Failed to collect Wi-Fi information",
            "timestamp": timestamp
        }
