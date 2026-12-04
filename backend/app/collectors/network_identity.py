import platform
import re
import subprocess

from app.collectors.wifi_scanner import get_windows_encoding


# ==========================================
# CONFIGURATION
# ==========================================

INTERFACE_NAME = "Wi-Fi"
IDENTITY_TIMEOUT = 5


# ==========================================
# NETWORK IDENTITY COLLECTOR
# ==========================================

def get_network_identity():

    if platform.system() != "Windows":
        return None

    try:

        result = subprocess.run(
            [
                "netsh",
                "wlan",
                "show",
                "interfaces",
            ],
            capture_output=True,
            encoding=get_windows_encoding(),
            errors="replace",
            timeout=IDENTITY_TIMEOUT,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )

        if result.returncode != 0:
            return None

        interfaces = []
        current = None

        # Parse wireless interfaces separately.

        for line in result.stdout.splitlines():

            if ":" not in line:
                continue

            key, value = line.split(":", 1)

            key = key.strip().lower()
            value = value.strip()

            if key == "name":

                current = {
                    "name": value,
                }

                interfaces.append(current)

            elif current is not None:

                current[key] = value

        # Select the NETRADAR wireless interface.

        fields = next(
            (
                item
                for item in interfaces
                if item.get("name") == INTERFACE_NAME
            ),
            None,
        )

        if fields is None:
            return None

        if fields.get("state", "").lower() != "connected":
            return None

        interface = fields.get("name", "")

        ssid = fields.get("ssid", "")

        bssid = (
            fields.get("ap bssid")
            or fields.get("bssid")
            or ""
        )

        bssid = bssid.strip().lower().replace("-", ":")

        if not interface or not ssid or not bssid:
            return None

        if not re.fullmatch(
            r"[0-9a-f]{2}(:[0-9a-f]{2}){5}",
            bssid,
        ):
            return None

        if bssid == "00:00:00:00:00:00":
            return None

        # Reject multicast and broadcast BSSIDs.

        if int(bssid.split(":")[0], 16) & 1:
            return None

        return (
            interface,
            ssid,
            bssid,
        )

    except (
        subprocess.TimeoutExpired,
        OSError,
    ):

        return None


# ==========================================
# STANDALONE TEST
# ==========================================

if __name__ == "__main__":

    import json

    identity = get_network_identity()

    print(
        json.dumps(
            identity,
            indent=4,
            ensure_ascii=True,
        )
    )
