import base64
import ipaddress
import json
import platform
import re
import subprocess

from datetime import datetime, timezone


# ==========================================
# CONFIGURATION
# ==========================================

INTERFACE_NAME = "Wi-Fi"
DISCOVERY_TIMEOUT = 20


# ==========================================
# POWERSHELL SCRIPT
# ==========================================

POWERSHELL_SCRIPT = r"""
$ErrorActionPreference = 'Stop'

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$adapter = Get-NetAdapter `
    -Name "Wi-Fi" `
    -ErrorAction Stop

$config = Get-NetIPConfiguration `
    -InterfaceIndex $adapter.ifIndex `
    -ErrorAction Stop

$addresses = @(
    $config.IPv4Address |
    Where-Object {
        $_.AddressState -eq "Preferred"
    } |
    ForEach-Object {
        [PSCustomObject]@{
            ip_address = [string]$_.IPAddress
            prefix_length = [int]$_.PrefixLength
        }
    }
)

$gateways = @(
    $config.IPv4DefaultGateway |
    Where-Object {
        $_.NextHop
    } |
    ForEach-Object {
        [string]$_.NextHop
    }
)

$neighbors = @()

if ($adapter.Status -eq "Up") {

    try {

        $neighbors = @(
            Get-NetNeighbor `
                -InterfaceIndex $adapter.ifIndex `
                -AddressFamily IPv4 `
                -ErrorAction Stop |
            ForEach-Object {
                [PSCustomObject]@{
                    ip_address = [string]$_.IPAddress
                    mac_address = [string]$_.LinkLayerAddress
                    state = [string]$_.State
                }
            }
        )

    } catch {

        if ($_.CategoryInfo.Category -ne "ObjectNotFound") {
            throw
        }
    }
}

$result = [PSCustomObject]@{
    interface = [string]$adapter.Name
    interface_index = [int]$adapter.ifIndex
    adapter_status = [string]$adapter.Status
    local_mac = [string]$adapter.MacAddress
    addresses = $addresses
    gateways = $gateways
    neighbors = $neighbors
}

$result | ConvertTo-Json -Depth 6 -Compress
"""


# ==========================================
# UTILITY FUNCTIONS
# ==========================================

def get_timestamp():
    return datetime.now(
        timezone.utc
    ).isoformat()


def normalize_mac(value):

    if not isinstance(value, str):
        return None

    value = value.strip().lower()
    value = value.replace("-", ":")

    if not re.fullmatch(
        r"[0-9a-f]{2}(:[0-9a-f]{2}){5}",
        value,
    ):
        return None

    # Reject unresolved MAC addresses.

    if value == "00:00:00:00:00:00":
        return None

    # Reject multicast and broadcast MACs.

    first_octet = int(
        value.split(":")[0],
        16,
    )

    if first_octet & 1:
        return None

    return value


def parse_ipv4(value):

    try:
        return ipaddress.IPv4Address(value)

    except (ValueError, TypeError):
        return None


def is_valid_host(address, network):

    if address is None:
        return False

    if address not in network:
        return False

    if (
        address.is_multicast
        or address.is_loopback
        or address.is_unspecified
    ):
        return False

    if network.prefixlen < 31:

        if address in (
            network.network_address,
            network.broadcast_address,
        ):
            return False

    if address == ipaddress.IPv4Address(
        "255.255.255.255"
    ):
        return False

    return True


# ==========================================
# ERROR RESPONSE
# ==========================================

def error_response(message):

    return {
        "status": "unavailable",

        "message": message,

        "discovery_method": "passive_neighbor_cache",

        "network": None,

        "summary": {
            "total_devices": 0,
            "local_devices": 0,
            "gateways": 0,
            "neighbors": 0,
            "reachable_neighbors": 0,
            "stale_neighbors": 0,
            "other_neighbors": 0,
        },

        "devices": [],

        "timestamp": get_timestamp(),
    }


# ==========================================
# POWERSHELL EXECUTION
# ==========================================

def collect_windows_neighbors():

    encoded_script = base64.b64encode(
        POWERSHELL_SCRIPT.encode("utf-16-le")
    ).decode("ascii")

    result = subprocess.run(
        [
            "powershell.exe",
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-EncodedCommand",
            encoded_script,
        ],

        capture_output=True,

        encoding="utf-8",

        errors="replace",

        timeout=DISCOVERY_TIMEOUT,

        creationflags=subprocess.CREATE_NO_WINDOW,
    )

    if result.returncode != 0:

        raise RuntimeError(
            "PowerShell failed to collect "
            "network neighbor information."
        )

    output = result.stdout.strip()

    if not output:

        raise RuntimeError(
            "PowerShell returned empty output."
        )

    raw = json.loads(output.lstrip("\ufeff"))

    if not isinstance(raw, dict):

        raise RuntimeError(
            "Unexpected PowerShell response format."
        )

    return raw


# ==========================================
# LOCAL NETWORK SELECTION
# ==========================================

def select_local_network(raw):

    candidates = []

    for item in raw.get("addresses", []):

        try:

            interface = ipaddress.IPv4Interface(
                f"{item['ip_address']}/"
                f"{item['prefix_length']}"
            )

            if not is_valid_host(
                interface.ip,
                interface.network,
            ):
                continue

            candidates.append(interface)

        except (
            ValueError,
            TypeError,
            KeyError,
        ):
            continue

    if not candidates:
        return None, None

    gateways = [
        parse_ipv4(value)
        for value in raw.get("gateways", [])
    ]

    # Prefer the subnet containing
    # the configured default gateway.

    for gateway in gateways:

        if gateway is None:
            continue

        for interface in candidates:

            if (
                is_valid_host(
                    gateway,
                    interface.network,
                )
                and gateway != interface.ip
            ):

                return interface, gateway

    # Support local networks without a gateway.

    return candidates[0], None


# ==========================================
# DEVICE OBJECT
# ==========================================

def create_device(
    ip_address,
    mac_address,
    role,
    state,
    interface,
    source,
):

    return {
        "ip_address": str(ip_address),

        "mac_address": normalize_mac(
            mac_address
        ),

        "role": role,

        "state": state,

        "interface": interface,

        "source": source,
    }


# ==========================================
# DEVICE DISCOVERY ENGINE
# ==========================================

def process_discovery(raw):

    if raw.get("adapter_status") != "Up":

        return error_response(
            "Wi-Fi adapter is not operational."
        )

    local_interface, gateway = (
        select_local_network(raw)
    )

    if local_interface is None:

        return error_response(
            "No valid IPv4 configuration "
            "was found on the Wi-Fi adapter."
        )

    local_ip = local_interface.ip

    network = local_interface.network

    interface_name = raw.get(
        "interface",
        INTERFACE_NAME,
    )

    devices = {}


    # ======================================
    # LOCAL DEVICE
    # ======================================

    devices[str(local_ip)] = create_device(

        ip_address=local_ip,

        mac_address=raw.get("local_mac"),

        role="local",

        state="Local",

        interface=interface_name,

        source="local_configuration",
    )


    # ======================================
    # DEFAULT GATEWAY
    # ======================================

    if gateway is not None:

        devices[str(gateway)] = create_device(

            ip_address=gateway,

            mac_address=None,

            role="gateway",

            state="Unknown",

            interface=interface_name,

            source="local_configuration",
        )


    # ======================================
    # PASSIVE NEIGHBOR DISCOVERY
    # ======================================

    for item in raw.get("neighbors", []):

        address = parse_ipv4(
            item.get("ip_address")
        )

        mac = normalize_mac(
            item.get("mac_address")
        )

        state = (
            item.get("state")
            or "Unknown"
        )


        # Reject invalid addresses,
        # multicast, broadcast and other subnets.

        if not is_valid_host(
            address,
            network,
        ):
            continue


        # Local device already included.

        if address == local_ip:
            continue


        # Reject unresolved neighbors.

        if mac is None:
            continue

        if state in (
            "Incomplete",
            "Unreachable",
        ):
            continue


        # Classify gateway or neighbor.

        role = (
            "gateway"
            if address == gateway
            else "neighbor"
        )


        # Dictionary prevents duplicate IP entries.

        devices[str(address)] = create_device(

            ip_address=address,

            mac_address=mac,

            role=role,

            state=state,

            interface=interface_name,

            source="neighbor_cache",
        )


    # ======================================
    # DEVICE SORTING
    # ======================================

    role_priority = {
        "gateway": 0,
        "local": 1,
        "neighbor": 2,
    }

    device_list = sorted(

        devices.values(),

        key=lambda device: (

            role_priority.get(
                device["role"],
                3,
            ),

            int(
                ipaddress.IPv4Address(
                    device["ip_address"]
                )
            ),
        ),
    )


    # ======================================
    # DEVICE SUMMARY
    # ======================================

    local_devices = [
        device
        for device in device_list
        if device["role"] == "local"
    ]

    gateways = [
        device
        for device in device_list
        if device["role"] == "gateway"
    ]

    neighbors = [
        device
        for device in device_list
        if device["role"] == "neighbor"
    ]

    reachable_neighbors = [
        device
        for device in neighbors
        if device["state"] == "Reachable"
    ]

    stale_neighbors = [
        device
        for device in neighbors
        if device["state"] == "Stale"
    ]

    other_neighbors = (
        len(neighbors)
        - len(reachable_neighbors)
        - len(stale_neighbors)
    )


    # ======================================
    # FINAL RESPONSE
    # ======================================

    return {
        "status": "success",

        "message": (
            "Local network inventory "
            "collected successfully."
        ),

        "discovery_method": (
            "passive_neighbor_cache"
        ),

        "network": {

            "interface": interface_name,

            "interface_index": raw.get(
                "interface_index"
            ),

            "local_ip": str(local_ip),

            "local_mac": normalize_mac(
                raw.get("local_mac")
            ),

            "gateway": (
                str(gateway)
                if gateway is not None
                else None
            ),

            "cidr": str(network),

            "subnet_mask": str(
                network.netmask
            ),

            "network_address": str(
                network.network_address
            ),

            "broadcast_address": str(
                network.broadcast_address
            ),

            "prefix_length": network.prefixlen,
        },

        "summary": {

            "total_devices": len(
                device_list
            ),

            "local_devices": len(
                local_devices
            ),

            "gateways": len(
                gateways
            ),

            "neighbors": len(
                neighbors
            ),

            "reachable_neighbors": len(
                reachable_neighbors
            ),

            "stale_neighbors": len(
                stale_neighbors
            ),

            "other_neighbors": other_neighbors,
        },

        "devices": device_list,

        "timestamp": get_timestamp(),
    }


# ==========================================
# MAIN COLLECTOR
# ==========================================

def discover_network_devices():

    if platform.system() != "Windows":

        return error_response(
            "Device discovery currently "
            "supports Windows only."
        )

    try:

        raw = collect_windows_neighbors()

        return process_discovery(raw)

    except subprocess.TimeoutExpired:

        return error_response(
            "Device discovery timed out."
        )

    except FileNotFoundError:

        return error_response(
            "Windows PowerShell was not found."
        )

    except json.JSONDecodeError:

        return error_response(
            "Unable to parse PowerShell output."
        )

    except RuntimeError as error:

        return error_response(str(error))

    except OSError:

        return error_response(
            "Unable to execute Windows PowerShell."
        )


# ==========================================
# STANDALONE TEST
# ==========================================

if __name__ == "__main__":

    result = discover_network_devices()

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
