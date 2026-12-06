import argparse
import ipaddress
import json
import os
import platform
import re
import subprocess
import time
import uuid

from datetime import datetime, timezone

from app.diagnostics.ping_diagnostics import (
    validate_target,
)


# ==========================================
# CONFIGURATION
# ==========================================

DEFAULT_RECORD_TYPE = "A"

PROCESS_TIMEOUT = 20

SUPPORTED_RECORD_TYPES = (
    "A",
    "AAAA",
    "CNAME",
    "MX",
    "NS",
    "TXT",
    "SOA",
    "PTR",
)


# ==========================================
# POWERSHELL DNS QUERY
# ==========================================

POWERSHELL_SCRIPT = r"""
$ErrorActionPreference = 'Stop'

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$queryName = $env:NETRADAR_DNS_NAME
$recordType = $env:NETRADAR_DNS_TYPE
$server = $env:NETRADAR_DNS_SERVER

$params = @{
    Name = $queryName
    Type = $recordType
    DnsOnly = $true
    NoHostsFile = $true
    QuickTimeout = $true
    ErrorAction = 'Stop'
}

if (-not [string]::IsNullOrWhiteSpace($server)) {
    $params['Server'] = $server
}

$records = @()

$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

try {

    $resolved = @(Resolve-DnsName @params)

    $stopwatch.Stop()

    $records = @(
        foreach ($record in $resolved) {

            $type = [string]$record.Type

            $data = [ordered]@{}

            switch ($type) {

                'A' {
                    $data['ip_address'] = [string]$record.IPAddress
                }

                'AAAA' {
                    $data['ip_address'] = [string]$record.IPAddress
                }

                'CNAME' {
                    $data['canonical_name'] = [string]$record.NameHost
                }

                'MX' {
                    $data['mail_server'] = [string]$record.NameExchange
                    $data['preference'] = $record.Preference
                }

                'NS' {
                    $data['name_server'] = [string]$record.NameHost
                }

                'TXT' {
                    $data['strings'] = @(
                        $record.Strings | ForEach-Object {
                            [string]$_
                        }
                    )
                }

                'PTR' {
                    $data['hostname'] = [string]$record.NameHost
                }

                'SOA' {
                    $data['primary_server'] = [string]$record.PrimaryServer
                    $data['administrator'] = [string]$record.NameAdministrator
                    $data['serial_number'] = $record.SerialNumber
                    $data['refresh_seconds'] = $record.TimeToZoneRefresh
                    $data['retry_seconds'] = $record.TimeToZoneFailureRetry
                    $data['expire_seconds'] = $record.TimeToExpiration
                    $data['minimum_ttl'] = $record.DefaultTTL
                }

                default {
                    $data['description'] = 'Unsupported record data'
                }
            }

            [PSCustomObject]@{
                name = [string]$record.Name
                type = $type
                ttl_seconds = $record.TTL
                section = [string]$record.Section
                data = $data
            }
        }
    )

    $result = [PSCustomObject]@{
        status = 'success'
        query_duration_ms = [Math]::Round(
            $stopwatch.Elapsed.TotalMilliseconds,
            2
        )
        records = $records
        error_code = $null
        error = $null
    }

}
catch {

    $stopwatch.Stop()

    $result = [PSCustomObject]@{
        status = 'failed'
        query_duration_ms = [Math]::Round(
            $stopwatch.Elapsed.TotalMilliseconds,
            2
        )
        records = @()
        error_code = [string]$_.FullyQualifiedErrorId
        error = [string]$_.Exception.Message
    }
}

$result | ConvertTo-Json -Depth 8 -Compress
"""


# ==========================================
# UTILITIES
# ==========================================

def get_timestamp():

    return datetime.now(
        timezone.utc
    ).isoformat()


# ==========================================
# RECORD TYPE VALIDATION
# ==========================================

def validate_record_type(record_type):

    if not isinstance(record_type, str):

        raise ValueError(
            "Invalid DNS record type."
        )

    record_type = record_type.strip().upper()

    if record_type not in SUPPORTED_RECORD_TYPES:

        raise ValueError(
            "Unsupported DNS record type. "
            "Supported types: "
            + ", ".join(SUPPORTED_RECORD_TYPES)
        )

    return record_type


# ==========================================
# DOMAIN VALIDATION
# ==========================================

def validate_domain(domain):

    if not isinstance(domain, str):

        raise ValueError(
            "Domain must be a string."
        )

    domain = domain.strip()

    if not domain:

        raise ValueError(
            "Domain is required."
        )

    # Reject URLs and IP literals.
    # PTR queries handle IP addresses separately.

    try:

        ipaddress.ip_address(domain.rstrip("."))

    except ValueError:

        pass

    else:

        raise ValueError(
            "Use record type PTR for reverse IP lookup."
        )

    # Remove one optional trailing dot.

    if domain.endswith("."):

        domain = domain[:-1]

    # Convert international domain names to ASCII.

    try:

        domain = domain.encode(
            "idna"
        ).decode("ascii").lower()

    except UnicodeError:

        raise ValueError(
            "Invalid domain name."
        ) from None

    if not 1 <= len(domain) <= 253:

        raise ValueError(
            "Invalid domain name length."
        )

    labels = domain.split(".")

    label_pattern = re.compile(
        r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
    )

    for label in labels:

        if not label_pattern.fullmatch(label):

            raise ValueError(
                "Invalid domain name."
            )

    # Use an absolute DNS name to avoid
    # automatic DNS suffix expansion.

    return domain + "."


# ==========================================
# PTR QUERY VALIDATION
# ==========================================

def validate_ptr_target(target):

    if not isinstance(target, str):

        raise ValueError(
            "PTR target must be an IP address."
        )

    try:

        address = ipaddress.ip_address(
            target.strip()
        )

    except ValueError:

        raise ValueError(
            "PTR requires a valid IPv4 or IPv6 address."
        ) from None

    if (
        address.is_unspecified
        or address.is_multicast
        or getattr(address, "scope_id", None)
    ):

        raise ValueError(
            "Unsupported reverse lookup address."
        )

    return address.reverse_pointer + "."


# ==========================================
# DEFAULT RESPONSE
# ==========================================

def build_response(
    target,
    record_type,
    server,
):

    return {
        "diagnostic_id": str(uuid.uuid4()),

        "type": "dns",

        "protocol": "DNS",

        "status": "unavailable",

        "message": None,

        "error": None,

        "error_code": None,

        "target": target,

        "query_name": None,

        "resolved": None,

        "parameters": {
            "record_type": record_type,
            "server": server,
            "resolver_mode": (
                "custom"
                if server
                else "system"
            ),
            "dns_only": True,
            "use_hosts_file": False,
            "process_timeout_seconds": PROCESS_TIMEOUT,
        },

        "summary": {
            "total_records": 0,
            "answer_records": 0,
            "authority_records": 0,
            "additional_records": 0,
            "matching_answer_records": 0,
            "record_types": {},
        },

        "records": [],

        "query_duration_ms": None,

        "duration_ms": None,

        "timestamp": get_timestamp(),

        "completed_at": None,
    }


# ==========================================
# RESPONSE FINALIZATION
# ==========================================

def finalize_response(response, start_time):

    response["duration_ms"] = round(
        (
            time.perf_counter() - start_time
        ) * 1000,
        2,
    )

    response["completed_at"] = get_timestamp()

    return response


# ==========================================
# DNS RECORD SUMMARY
# ==========================================

def build_summary(records, record_type):

    record_types = {}

    for record in records:

        current_type = record.get(
            "type",
            "Unknown",
        )

        record_types[current_type] = (
            record_types.get(current_type, 0)
            + 1
        )

    answers = [
        record
        for record in records
        if str(
            record.get("section", "")
        ).lower() == "answer"
    ]

    matching_answers = [
        record
        for record in answers
        if record.get("type") == record_type
    ]

    return {
        "total_records": len(records),

        "answer_records": len(answers),

        "authority_records": sum(
            str(
                record.get("section", "")
            ).lower() == "authority"
            for record in records
        ),

        "additional_records": sum(
            str(
                record.get("section", "")
            ).lower() == "additional"
            for record in records
        ),

        "matching_answer_records": len(
            matching_answers
        ),

        "record_types": record_types,
    }


# ==========================================
# DNS ERROR CLASSIFICATION
# ==========================================

def classify_dns_error(error_code):

    code = str(
        error_code or ""
    ).upper()

    if "DNS_ERROR_RCODE_NAME_ERROR" in code:

        return (
            "nxdomain",
            "The queried DNS name does not exist "
            "according to the resolver.",
        )

    if "DNS_INFO_NO_RECORDS" in code:

        return (
            "no_records",
            "No requested DNS records were returned.",
        )

    if (
        "ERROR_TIMEOUT" in code
        or "DNS_ERROR_TIMEOUT" in code
        or "DNS_ERROR_NO_DNS_SERVERS" in code
    ):

        return (
            "timeout"
            if "TIMEOUT" in code
            else "failed",
            "DNS resolution timed out or "
            "no DNS server was available.",
        )

    if "DNS_ERROR_RCODE_SERVER_FAILURE" in code:

        return (
            "servfail",
            "The DNS resolver reported a server failure.",
        )

    if "DNS_ERROR_RCODE_REFUSED" in code:

        return (
            "refused",
            "The DNS server refused the query.",
        )

    return (
        "failed",
        "DNS resolution could not be completed.",
    )


# ==========================================
# DNS DIAGNOSTICS ENGINE
# ==========================================

def run_dns_diagnostics(
    target,
    record_type=DEFAULT_RECORD_TYPE,
    server=None,
):

    start_time = time.perf_counter()

    response = build_response(
        target=target,
        record_type=record_type,
        server=server,
    )

    # ======================================
    # INPUT VALIDATION
    # ======================================

    try:

        record_type = validate_record_type(
            record_type
        )

        if record_type == "PTR":

            query_name = validate_ptr_target(
                target
            )

        else:

            query_name = validate_domain(
                target
            )

        if server is not None:

            server = validate_target(
                server
            )

        response["target"] = target.strip()

        response["query_name"] = query_name

        response["parameters"]["record_type"] = (
            record_type
        )

        response["parameters"]["server"] = server

    except ValueError as error:

        response["message"] = (
            "Invalid diagnostic input."
        )

        response["error"] = str(error)

        return finalize_response(
            response,
            start_time,
        )

    # ======================================
    # PLATFORM VALIDATION
    # ======================================

    if platform.system() != "Windows":

        response["message"] = (
            "DNS diagnostics unavailable."
        )

        response["error"] = (
            "Windows operating system required."
        )

        return finalize_response(
            response,
            start_time,
        )

    # ======================================
    # ENVIRONMENT VARIABLES
    # ======================================

    env = os.environ.copy()

    env["NETRADAR_DNS_NAME"] = query_name

    env["NETRADAR_DNS_TYPE"] = record_type

    env["NETRADAR_DNS_SERVER"] = server or ""

    # ======================================
    # EXECUTE DNS QUERY
    # ======================================

    try:

        result = subprocess.run(
            [
                "powershell.exe",
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                POWERSHELL_SCRIPT,
            ],
            capture_output=True,
            text=True,
            encoding="utf-8-sig",
            errors="replace",
            timeout=PROCESS_TIMEOUT,
            creationflags=subprocess.CREATE_NO_WINDOW,
            check=True,
            shell=False,
            env=env,
        )

        data = json.loads(
            result.stdout
        )

        if not isinstance(data, dict):

            raise ValueError(
                "Invalid DNS response format."
            )

        if data.get("status") not in (
            "success",
            "failed",
        ):

            raise ValueError(
                "Unexpected DNS collector status."
            )

    except subprocess.TimeoutExpired:

        response["status"] = "timeout"

        response["message"] = (
            "DNS diagnostics exceeded "
            "the execution time limit."
        )

        response["error"] = (
            "DNS process timed out."
        )

        return finalize_response(
            response,
            start_time,
        )

    except (
        subprocess.CalledProcessError,
        json.JSONDecodeError,
        OSError,
        ValueError,
        TypeError,
    ):

        response["message"] = (
            "Unable to execute DNS diagnostics."
        )

        response["error"] = (
            "DNS collector execution or parsing failed."
        )

        return finalize_response(
            response,
            start_time,
        )

    # ======================================
    # DNS QUERY METADATA
    # ======================================

    response["query_duration_ms"] = data.get(
        "query_duration_ms"
    )

    # ======================================
    # DNS RESOLUTION FAILURE
    # ======================================

    if data.get("status") == "failed":

        response["error_code"] = data.get(
            "error_code"
        )

        response["error"] = data.get(
            "error"
        )

        status, message = classify_dns_error(
            response["error_code"]
        )

        response["status"] = status

        response["message"] = message

        if status in ("nxdomain", "no_records"):

            response["resolved"] = False

        return finalize_response(
            response,
            start_time,
        )

    # ======================================
    # DNS RECORD PROCESSING
    # ======================================

    records = data.get("records")

    if not isinstance(records, list):

        response["error"] = (
            "Unexpected DNS records format."
        )

        response["message"] = (
            "Unable to process DNS results."
        )

        return finalize_response(
            response,
            start_time,
        )

    if any(
        not isinstance(record, dict)
        for record in records
    ):

        response["error"] = (
            "Invalid DNS record entry."
        )

        response["message"] = (
            "Unable to process DNS results."
        )

        return finalize_response(
            response,
            start_time,
        )

    response["records"] = records

    response["summary"] = build_summary(
        records,
        record_type,
    )

    # ======================================
    # RESULT INTERPRETATION
    # ======================================

    matching_answers = response["summary"][
        "matching_answer_records"
    ]

    if matching_answers > 0:

        response["status"] = "success"

        response["resolved"] = True

        response["message"] = (
            "Requested DNS records were "
            "successfully resolved."
        )

    else:

        response["status"] = "no_records"

        response["resolved"] = False

        response["message"] = (
            "The query completed, but no matching "
            "answer records were returned."
        )

    return finalize_response(
        response,
        start_time,
    )


# ==========================================
# STANDALONE CLI
# ==========================================

if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description=(
            "NETRADAR DNS Diagnostics"
        )
    )

    parser.add_argument(
        "target",
        help="Domain name or IP address for PTR",
    )

    parser.add_argument(
        "--type",
        dest="record_type",
        default=DEFAULT_RECORD_TYPE,
        help="DNS record type",
    )

    parser.add_argument(
        "--server",
        default=None,
        help="Optional DNS server IPv4 address",
    )

    args = parser.parse_args()

    result = run_dns_diagnostics(
        target=args.target,
        record_type=args.record_type,
        server=args.server,
    )

    print(
        json.dumps(
            result,
            indent=4,
            ensure_ascii=True,
        )
    )
