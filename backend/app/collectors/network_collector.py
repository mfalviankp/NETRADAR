import subprocess
import json
import ipaddress
import platform
import os

from datetime import datetime, timezone
from app.collectors.wifi_collector import get_wifi_information


def get_network_configuration():
    """Mengambil konfigurasi jaringan Wi-Fi dari Windows."""

    timestamp = datetime.now(timezone.utc).isoformat()

    if platform.system() != "Windows":
        return {
            "status": "unavailable",
            "error": "Windows operating system required",
            "timestamp": timestamp
        }

    wifi = get_wifi_information()

    if wifi.get("connected") is not True:
        return {
            "status": "unavailable",
            "error": "No connected Wi-Fi interface detected",
            "timestamp": timestamp
        }

    interface = wifi.get("interface")

    script = """
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

    $config = Get-NetIPConfiguration `
        -InterfaceAlias $env:NETRADAR_INTERFACE

    $ip = Get-NetIPAddress `
        -InterfaceIndex $config.InterfaceIndex `
        -AddressFamily IPv4 |
        Where-Object {
            $_.AddressState -eq 'Preferred' -and
            -not $_.SkipAsSource
        } |
        Select-Object -First 1

    $dns = @(
        Get-DnsClientServerAddress `
            -InterfaceIndex $config.InterfaceIndex |
        ForEach-Object { $_.ServerAddresses }
    )

    $gateway = @(
        $config.IPv4DefaultGateway |
        ForEach-Object { $_.NextHop }
    )

    [PSCustomObject]@{
        interface = $config.InterfaceAlias
        interface_index = $config.InterfaceIndex
        adapter = $config.InterfaceDescription
        ipv4_address = $ip.IPAddress
        prefix_length = $ip.PrefixLength
        gateway = $gateway
        dns_servers = $dns
        ip_assignment = [string]$ip.PrefixOrigin
    } | ConvertTo-Json -Depth 4 -Compress
    """

    try:
        env = os.environ.copy()
        env["NETRADAR_INTERFACE"] = interface

        result = subprocess.run(
            [
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                script
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            check=True,
            env=env
        )

        data = json.loads(result.stdout)

        ipv4 = data.get("ipv4_address")
        prefix = data.get("prefix_length")

        data["subnet_mask"] = None
        data["network_address"] = None
        data["broadcast_address"] = None
        data["cidr"] = None
        data["total_addresses"] = None

        if ipv4 and prefix is not None:

            network = ipaddress.IPv4Network(
                f"{ipv4}/{prefix}",
                strict=False
            )

            data["subnet_mask"] = str(
                network.netmask
            )

            data["network_address"] = str(
                network.network_address
            )

            data["broadcast_address"] = str(
                network.broadcast_address
            )

            data["cidr"] = str(network)

            data["total_addresses"] = (
                network.num_addresses
            )

        data["status"] = "success"
        data["timestamp"] = timestamp

        return data

    except subprocess.TimeoutExpired:
        return {
            "status": "unavailable",
            "error": "Network collection timed out",
            "timestamp": timestamp
        }

    except (
        subprocess.CalledProcessError,
        json.JSONDecodeError,
        OSError,
        ValueError
    ):
        return {
            "status": "unavailable",
            "error": "Failed to collect network configuration",
            "timestamp": timestamp
        }
