import math

from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone, timedelta
from pathlib import Path

from app.history.database import (
    DATABASE_PATH,
    connect_database,
)


RETENTION_DAYS = 30
HISTORY_TABLES = {
    "traffic_samples": "sampled_at",
    "latency_samples": "sampled_at",
    "wifi_samples": "sampled_at",
    "alert_events": "occurred_at",
}


# ==========================================
# DATA VALIDATION
# ==========================================

def normalize_timestamp(value=None):

    try:
        timestamp = datetime.fromisoformat(
            str(value).replace("Z", "+00:00")
        )

        if timestamp.tzinfo is None:
            raise ValueError("Timezone required")

    except (ValueError, TypeError, OverflowError):
        timestamp = datetime.now(timezone.utc)

    return timestamp.astimezone(
        timezone.utc
    ).isoformat(timespec="microseconds")


def number(value, minimum=None, maximum=None):

    if isinstance(value, bool):
        return None

    if not isinstance(value, (int, float)):
        return None

    value = float(value)

    if not math.isfinite(value):
        return None

    if minimum is not None and value < minimum:
        return None

    if maximum is not None and value > maximum:
        return None

    return value


def counter(value):

    if isinstance(value, bool):
        return None

    if not isinstance(value, int):
        return None

    if not 0 <= value <= 9223372036854775807:
        return None

    return value


def dictionary(value):

    return value if isinstance(value, dict) else {}


# ==========================================
# PREPARE TRAFFIC RECORD
# ==========================================

def prepare_traffic(session_id, data):

    status = str(
        data.get("status", "unavailable")
    )

    valid = status == "success"

    return (
        session_id,
        normalize_timestamp(data.get("timestamp")),
        status,

        number(data.get("download_mbps"), 0)
        if valid else None,

        number(data.get("upload_mbps"), 0)
        if valid else None,

        counter(data.get("bytes_received"))
        if valid else None,

        counter(data.get("bytes_sent"))
        if valid else None,
    )


# ==========================================
# PREPARE LATENCY RECORD
# ==========================================

def prepare_latency(session_id, data):

    gateway = dictionary(data.get("gateway"))
    internet = dictionary(data.get("internet"))

    gateway_success = (
        gateway.get("status") == "success"
    )

    internet_success = (
        internet.get("status") == "success"
    )

    gateway_measured = gateway.get("status") in (
        "success", "no_reply"
    )

    internet_measured = internet.get("status") in (
        "success", "no_reply"
    )

    return (
        session_id,

        normalize_timestamp(data.get("timestamp")),

        str(data.get("status", "unavailable")),

        number(gateway.get("latency_ms"), 0)
        if gateway_success else None,

        number(internet.get("latency_ms"), 0)
        if internet_success else None,

        number(gateway.get("jitter_ms"), 0)
        if gateway_success else None,

        number(internet.get("jitter_ms"), 0)
        if internet_success else None,

        number(
            gateway.get("packet_loss_percent"),
            0,
            100,
        ) if gateway_measured else None,

        number(
            internet.get("packet_loss_percent"),
            0,
            100,
        ) if internet_measured else None,
    )


# ==========================================
# PREPARE WIFI RECORD
# ==========================================

def prepare_wifi(session_id, data):

    status = str(
        data.get("status", "unavailable")
    )

    connected = data.get("connected")

    if (
        status not in {
            "success",
            "connected",
            "disconnected",
            "partial",
        }
        or not isinstance(connected, bool)
    ):
        connected = None

    return (
        session_id,

        normalize_timestamp(data.get("timestamp")),

        status,

        int(connected)
        if connected is not None else None,

        number(
            data.get("rssi_dbm"),
            -120,
            -1,
        ) if connected is True else None,

        number(
            data.get("signal_strength"),
            0,
            100,
        ) if connected is True else None,
    )


# ==========================================
# PREPARE ALERT EVENT
# ==========================================

def prepare_alert_event(session_id, event):

    return (
        str(event["id"]),
        str(event["alert_id"]),
        session_id,

        normalize_timestamp(
            event.get("timestamp")
        ),

        str(event["kind"]),
        str(event["severity"]),
        str(event["key"]),
        str(event["title"]),
        str(event["message"]),

        number(event.get("value")),

        str(event.get("unit") or ""),
    )


# ==========================================
# SQL STATEMENTS
# ==========================================

INSERT_STATEMENTS = {

    "traffic": """
        INSERT INTO traffic_samples (
            session_id,
            sampled_at,
            status,
            download_mbps,
            upload_mbps,
            bytes_received,
            bytes_sent
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id, sampled_at)
        DO NOTHING
    """,

    "latency": """
        INSERT INTO latency_samples (
            session_id,
            sampled_at,
            status,
            gateway_rtt_ms,
            internet_rtt_ms,
            gateway_jitter_ms,
            internet_jitter_ms,
            gateway_packet_loss_percent,
            packet_loss_percent
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id, sampled_at)
        DO NOTHING
    """,

    "wifi": """
        INSERT INTO wifi_samples (
            session_id,
            sampled_at,
            status,
            connected,
            rssi_dbm,
            signal_percent
        )
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id, sampled_at)
        DO NOTHING
    """,

    "alert": """
        INSERT INTO alert_events (
            event_id,
            alert_id,
            session_id,
            occurred_at,
            kind,
            severity,
            rule_key,
            title,
            message,
            value,
            unit
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(event_id)
        DO NOTHING
    """,
}


# ==========================================
# HISTORY REPOSITORY
# ==========================================

class HistoryRepository:

    def __init__(
        self,
        path: Path = DATABASE_PATH,
    ):

        self.path = Path(path)


    # ======================================
    # OPTIMIZED BATCH INSERTION
    # ======================================

    def write_batch(self, records):

        if not records:
            return 0

        # Group records by telemetry source.

        grouped_records = defaultdict(list)

        for source, values in records:

            if source not in INSERT_STATEMENTS:
                raise ValueError(
                    f"Unknown history source: {source}"
                )

            grouped_records[source].append(
                values
            )

        # Execute grouped inserts within
        # a single atomic transaction.

        with closing(
            connect_database(self.path)
        ) as connection:

            with connection:

                for source, values in grouped_records.items():

                    connection.executemany(
                        INSERT_STATEMENTS[source],
                        values,
                    )

            return connection.total_changes


    # ======================================
    # DATA RETENTION
    # ======================================

    def prune(
        self,
        retention_days=RETENTION_DAYS,
    ):

        if (
            not isinstance(retention_days, int)
            or isinstance(retention_days, bool)
            or retention_days < 1
        ):
            raise ValueError(
                "Invalid retention period."
            )

        cutoff = normalize_timestamp(
            datetime.now(timezone.utc)
            - timedelta(days=retention_days)
        )

        with closing(connect_database(self.path)) as connection, connection:
            for table, timestamp in HISTORY_TABLES.items():
                connection.execute(
                    f"DELETE FROM {table} WHERE {timestamp} < ?", (cutoff,)
                )
            return connection.total_changes

    def clear(self):
        with closing(connect_database(self.path)) as connection, connection:
            for table in HISTORY_TABLES:
                connection.execute(f"DELETE FROM {table}")
            return connection.total_changes

    def counts(self):
        with closing(connect_database(self.path)) as connection:
            connection.execute("BEGIN")
            return {
                table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                for table in HISTORY_TABLES
            }
