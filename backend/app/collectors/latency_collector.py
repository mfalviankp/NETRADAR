import subprocess
import json
import os
import ipaddress
import platform

from datetime import datetime, timezone
from statistics import mean

from app.collectors.network_collector import (
    get_network_configuration
)


def measure_latency(target, count=5, timeout_ms=1000):
    """Mengukur latency, jitter dan packet loss."""

    timestamp = datetime.now(timezone.utc).isoformat()

    try:
        target = str(ipaddress.IPv4Address(target))
    except ValueError:
        return {
            "status": "unavailable",
            "error": "Invalid IPv4 target",
            "timestamp": timestamp
        }

    if platform.system() != "Windows":
        return {
            "status": "unavailable",
            "target": target,
            "error": "Windows operating system required",
            "timestamp": timestamp
        }

    if not 2 <= count <= 20 or not 100 <= timeout_ms <= 5000:
        return {
            "status": "unavailable",
            "target": target,
            "error": "Invalid measurement parameters",
            "timestamp": timestamp
        }

    # Menggunakan Windows .NET Ping melalui PowerShell
    script = """
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

    $target = $env:NETRADAR_PING_TARGET
    $count = [int]$env:NETRADAR_PING_COUNT
    $timeout = [int]$env:NETRADAR_PING_TIMEOUT

    $pinger = New-Object System.Net.NetworkInformation.Ping

    try {
        $samples = @(
            for ($i = 0; $i -lt $count; $i++) {

                $reply = $pinger.Send($target, $timeout)
                $rtt = $null

                if ($reply.Status -eq 'Success') {
                    $rtt = $reply.RoundtripTime
                }

                [PSCustomObject]@{
                    sequence = $i + 1
                    status = [string]$reply.Status
                    rtt_ms = $rtt
                }

                if ($i -lt ($count - 1)) {
                    Start-Sleep -Milliseconds 250
                }
            }
        )

        [PSCustomObject]@{
            samples = $samples
        } | ConvertTo-Json -Depth 4 -Compress
    }
    finally {
        $pinger.Dispose()
    }
    """

    try:
        env = os.environ.copy()

        env["NETRADAR_PING_TARGET"] = target
        env["NETRADAR_PING_COUNT"] = str(count)
        env["NETRADAR_PING_TIMEOUT"] = str(timeout_ms)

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
            encoding="utf-8-sig",
            errors="replace",
            timeout=15 + count * (timeout_ms / 1000 + 0.25),
            check=True,
            env=env
        )

        data = json.loads(result.stdout)
        samples = data["samples"]

        if len(samples) != count:
            raise ValueError("Incomplete probe results")

        # Ambil RTT dari probe yang berhasil
        rtts = [
            sample["rtt_ms"]
            for sample in samples
            if sample["status"] == "Success"
            and sample["rtt_ms"] is not None
        ]

        packets_sent = len(samples)
        packets_received = len(rtts)

        packets_lost = (
            packets_sent - packets_received
        )

        packet_loss = (
            packets_lost / packets_sent
        ) * 100

        # Menghitung rata-rata latency
        latency = (
            mean(rtts)
            if rtts
            else None
        )

        # Menghitung jitter dari probe berurutan
        differences = []

        for previous, current in zip(
            samples,
            samples[1:]
        ):
            if (
                previous["status"] == "Success"
                and current["status"] == "Success"
                and previous["rtt_ms"] is not None
                and current["rtt_ms"] is not None
            ):
                differences.append(
                    abs(
                        current["rtt_ms"]
                        - previous["rtt_ms"]
                    )
                )

        jitter = (
            mean(differences)
            if differences
            else None
        )

        return {
            "status": (
                "success"
                if packets_received > 0
                else "no_reply"
            ),

            "target": target,

            "reachable": packets_received > 0,

            "latency_ms": (
                round(latency, 2)
                if latency is not None
                else None
            ),

            "min_latency_ms": (
                min(rtts)
                if rtts
                else None
            ),

            "max_latency_ms": (
                max(rtts)
                if rtts
                else None
            ),

            "jitter_ms": (
                round(jitter, 2)
                if jitter is not None
                else None
            ),

            "packet_loss_percent": round(
                packet_loss, 2
            ),

            "packets_sent": packets_sent,
            "packets_received": packets_received,
            "packets_lost": packets_lost,

            "samples": samples,

            "timestamp": timestamp
        }

    except subprocess.TimeoutExpired:
        return {
            "status": "unavailable",
            "target": target,
            "reachable": None,
            "error": "Latency measurement timed out",
            "timestamp": timestamp
        }

    except (
        subprocess.CalledProcessError,
        json.JSONDecodeError,
        OSError,
        ValueError,
        KeyError,
        TypeError
    ):
        return {
            "status": "unavailable",
            "target": target,
            "reachable": None,
            "error": "Failed to measure latency",
            "timestamp": timestamp
        }


def get_latency_information():
    """Mengukur kualitas koneksi lokal dan internet."""

    timestamp = datetime.now(timezone.utc).isoformat()

    config = get_network_configuration()

    if config.get("status") != "success":
        return {
            "status": "unavailable",
            "error": "Wi-Fi configuration unavailable",
            "timestamp": timestamp
        }

    gateways = config.get("gateway") or []

    # Gateway dideteksi secara otomatis
    if gateways:
        gateway_result = measure_latency(
            gateways[0]
        )
    else:
        gateway_result = {
            "status": "unavailable",
            "reachable": None,
            "error": "Default gateway not found"
        }

    # Pengujian menuju target internet
    internet_result = measure_latency(
        "1.1.1.1"
    )

    valid_results = sum(
        result.get("status") in ("success", "no_reply")
        for result in (gateway_result, internet_result)
    )

    status = {
        0: "unavailable",
        1: "partial",
        2: "success"
    }[valid_results]

    return {
        "status": status,
        "interface": config.get("interface"),
        "gateway": gateway_result,
        "internet": internet_result,
        "timestamp": timestamp
    }
