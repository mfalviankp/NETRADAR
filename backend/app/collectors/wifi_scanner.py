import ctypes
import platform
import re
import subprocess

from datetime import datetime, timezone


# ==========================================
# CONFIGURATION
# ==========================================

SCAN_TIMEOUT = 15

SCAN_COMMAND = [
    "netsh",
    "wlan",
    "show",
    "networks",
    "mode=bssid",
]


# ==========================================
# UTILITY FUNCTIONS
# ==========================================

def get_timestamp():
    return datetime.now(timezone.utc).isoformat()


def get_windows_encoding():
    try:
        code_page = ctypes.windll.kernel32.GetOEMCP()
        return f"cp{code_page}"
    except Exception:
        return "utf-8"


def parse_integer(value):
    match = re.match(r"\s*(\d+)", value)

    if match:
        return int(match.group(1))

    return None


def parse_percentage(value):
    match = re.search(r"(\d+)\s*%", value)

    if match:
        percentage = int(match.group(1))

        if 0 <= percentage <= 100:
            return percentage

    return None


def normalize_band(value):
    normalized = value.lower().replace(" ", "")

    if normalized == "2.4ghz":
        return "2.4 GHz"

    if normalized == "5ghz":
        return "5 GHz"

    if normalized == "6ghz":
        return "6 GHz"

    return None


def get_signal_quality(signal):
    if signal is None:
        return "Unknown"

    if signal >= 75:
        return "Excellent"

    if signal >= 40:
        return "Moderate"

    return "Weak"


# ==========================================
# EMPTY SUMMARY
# ==========================================

def empty_summary():
    return {
        "total_networks": 0,
        "total_access_points": 0,
        "band_2_4_ghz": 0,
        "band_5_ghz": 0,
        "band_6_ghz": 0,
        "unknown_band": 0,
        "strongest_signal": None,
        "average_signal": None,
    }


# ==========================================
# ERROR RESPONSE
# ==========================================

def error_response(message):
    return {
        "status": "unavailable",
        "message": message,
        "interfaces": [],
        "summary": empty_summary(),
        "networks": [],
        "timestamp": get_timestamp(),
    }


# ==========================================
# NETWORK OBJECT
# ==========================================

def create_network(ssid, interface):
    return {
        "ssid": ssid,
        "hidden": not bool(ssid),
        "interface": interface,
        "network_type": None,
        "authentication": None,
        "encryption": None,
        "access_point_count": 0,
        "access_points": [],
    }


# ==========================================
# ACCESS POINT OBJECT
# ==========================================

def create_access_point(bssid):
    return {
        "bssid": bssid.lower(),
        "signal_strength": None,
        "signal_quality": "Unknown",
        "radio_type": None,
        "band": None,
        "channel": None,
        "connected_stations": None,
        "channel_utilization_raw": None,
        "channel_utilization_percent": None,
        "medium_available_capacity": None,
    }


# ==========================================
# NETSH OUTPUT PARSER
# ==========================================

def parse_wifi_scan(output):
    networks = []
    interfaces = []
    reported_counts = []

    current_interface = None
    current_network = None
    current_ap = None

    for raw_line in output.splitlines():

        line = raw_line.strip()

        if not line:
            continue

        # ==================================
        # INTERFACE NAME
        # ==================================

        interface_match = re.match(
            r"^Interface name\s*:\s*(.*)$",
            line,
            re.IGNORECASE,
        )

        if interface_match:
            current_interface = (
                interface_match.group(1).strip()
            )

            if current_interface not in interfaces:
                interfaces.append(current_interface)

            current_network = None
            current_ap = None

            continue

        # ==================================
        # REPORTED NETWORK COUNT
        # ==================================

        count_match = re.search(
            r"There\s+(?:are|is)\s+(\d+)"
            r"\s+networks?\s+currently visible",
            line,
            re.IGNORECASE,
        )

        if count_match:
            reported_counts.append(
                int(count_match.group(1))
            )

            continue

        # ==================================
        # SSID
        # ==================================

        ssid_match = re.match(
            r"^SSID\s+\d+\s*:\s*(.*)$",
            line,
            re.IGNORECASE,
        )

        if ssid_match:
            ssid = ssid_match.group(1).strip()

            current_network = create_network(
                ssid,
                current_interface,
            )

            networks.append(current_network)

            current_ap = None

            continue

        if current_network is None:
            continue

        # ==================================
        # BSSID
        # ==================================

        bssid_match = re.match(
            r"^BSSID\s+\d+\s*:\s*"
            r"([0-9a-f]{2}(?::[0-9a-f]{2}){5})$",
            line,
            re.IGNORECASE,
        )

        if bssid_match:
            bssid = bssid_match.group(1)

            current_ap = create_access_point(bssid)

            current_network["access_points"].append(
                current_ap
            )

            continue

        # ==================================
        # KEY-VALUE FIELD
        # ==================================

        if ":" not in line:
            continue

        key, value = line.split(":", 1)

        key = key.strip().lower()
        value = value.strip()

        # ==================================
        # NETWORK INFORMATION
        # ==================================

        if key == "network type":
            current_network["network_type"] = value

        elif key == "authentication":
            current_network["authentication"] = value

        elif key == "encryption":
            current_network["encryption"] = value

        if current_ap is None:
            continue

        # ==================================
        # ACCESS POINT INFORMATION
        # ==================================

        if key == "signal":
            signal = parse_percentage(value)

            current_ap["signal_strength"] = signal

            current_ap["signal_quality"] = (
                get_signal_quality(signal)
            )

        elif key == "radio type":
            current_ap["radio_type"] = value

        elif key == "band":
            current_ap["band"] = normalize_band(value)

        elif key == "channel":
            current_ap["channel"] = parse_integer(
                value
            )

        # ==================================
        # OPTIONAL BSS LOAD INFORMATION
        # ==================================

        elif key == "connected stations":
            current_ap["connected_stations"] = (
                parse_integer(value)
            )

        elif key == "channel utilization":
            raw_utilization = parse_integer(value)

            if (
                raw_utilization is not None
                and 0 <= raw_utilization <= 255
            ):
                current_ap[
                    "channel_utilization_raw"
                ] = raw_utilization

            current_ap[
                "channel_utilization_percent"
            ] = parse_percentage(value)

        elif key == "medium available capacity":
            current_ap[
                "medium_available_capacity"
            ] = parse_integer(value)

    # ======================================
    # VALIDATE PARSED OUTPUT
    # ======================================

    if not networks and not reported_counts:
        return error_response(
            "Wi-Fi scan output could not be parsed. "
            "Check WLAN service, adapter, permissions, "
            "and Windows language."
        )

    if (
        reported_counts
        and sum(reported_counts) > 0
        and not networks
    ):
        return error_response(
            "Networks were reported but no SSID "
            "records could be parsed."
        )

    # ======================================
    # SORT ACCESS POINTS BY SIGNAL
    # ======================================

    for network in networks:

        network["access_points"].sort(
            key=lambda ap: (
                ap["signal_strength"]
                if ap["signal_strength"] is not None
                else -1
            ),
            reverse=True,
        )

        network["access_point_count"] = len(
            network["access_points"]
        )

    # ======================================
    # SORT NETWORKS BY STRONGEST SIGNAL
    # ======================================

    def strongest_network_signal(network):

        signals = [
            ap["signal_strength"]
            for ap in network["access_points"]
            if ap["signal_strength"] is not None
        ]

        return max(signals, default=-1)

    networks.sort(
        key=strongest_network_signal,
        reverse=True,
    )

    # ======================================
    # SUMMARY GENERATION
    # ======================================

    summary = empty_summary()

    summary["total_networks"] = len(networks)

    signals = []

    for network in networks:

        for ap in network["access_points"]:

            summary["total_access_points"] += 1

            band = ap["band"]

            if band == "2.4 GHz":
                summary["band_2_4_ghz"] += 1

            elif band == "5 GHz":
                summary["band_5_ghz"] += 1

            elif band == "6 GHz":
                summary["band_6_ghz"] += 1

            else:
                summary["unknown_band"] += 1

            if ap["signal_strength"] is not None:
                signals.append(
                    ap["signal_strength"]
                )

    if signals:

        summary["strongest_signal"] = max(signals)

        summary["average_signal"] = round(
            sum(signals) / len(signals),
            2,
        )

    # ======================================
    # RESULT STATUS
    # ======================================

    partial = (
        (
            bool(reported_counts)
            and sum(reported_counts) != len(networks)
        )
        or any(
            not network["access_points"]
            for network in networks
        )
    )

    status = "partial" if partial else "success"

    if partial:
        message = (
            "Wi-Fi information was collected "
            "but some records may be incomplete."
        )

    elif not networks:
        message = "No visible Wi-Fi networks reported."

    else:
        message = "Wi-Fi scan completed successfully."

    # ======================================
    # FINAL RESULT
    # ======================================

    return {
        "status": status,
        "message": message,
        "interfaces": interfaces,
        "summary": summary,
        "networks": networks,
        "timestamp": get_timestamp(),
    }


# ==========================================
# MAIN WIFI SCANNER
# ==========================================

def scan_wifi_networks():

    if platform.system() != "Windows":
        return error_response(
            "Wi-Fi scanning currently supports "
            "Windows only."
        )

    try:

        result = subprocess.run(
            SCAN_COMMAND,
            capture_output=True,
            timeout=SCAN_TIMEOUT,
            encoding=get_windows_encoding(),
            errors="replace",
            creationflags=subprocess.CREATE_NO_WINDOW,
        )

        if result.returncode != 0:
            return error_response(
                "Windows Netsh failed to retrieve "
                "Wi-Fi networks."
            )

        output = result.stdout.strip()

        if not output:
            return error_response(
                "Windows Netsh returned empty output."
            )

        return parse_wifi_scan(output)

    except subprocess.TimeoutExpired:
        return error_response(
            "Wi-Fi scanning request timed out."
        )

    except FileNotFoundError:
        return error_response(
            "Windows Netsh command was not found."
        )

    except OSError:
        return error_response(
            "Unable to execute Windows Netsh."
        )


# ==========================================
# STANDALONE TEST
# ==========================================

if __name__ == "__main__":

    import json

    result = scan_wifi_networks()

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
