import math

from contextlib import closing
from dataclasses import dataclass
from datetime import datetime, timezone, timedelta
from pathlib import Path

from app.history.database import (
    DATABASE_PATH,
    connect_database,
)


# ==========================================
# HISTORY CONFIGURATION
# ==========================================

MAX_RANGE_DAYS = 30

DEFAULT_RANGE_HOURS = 24

MIN_BUCKET_SECONDS = 10


SOURCE_CONFIG = {
    "traffic": {
        "table": "traffic_samples",
        "metrics": (
            "download_mbps",
            "upload_mbps",
        ),
    },

    "latency": {
        "table": "latency_samples",
        "metrics": (
            "gateway_rtt_ms",
            "internet_rtt_ms",
            "gateway_jitter_ms",
            "internet_jitter_ms",
            "gateway_packet_loss_percent",
            "packet_loss_percent",
        ),
    },

    "wifi": {
        "table": "wifi_samples",
        "metrics": (
            "rssi_dbm",
            "signal_percent",
        ),
    },
}


# ==========================================
# TIME RANGE
# ==========================================

def utc_iso(value):

    return value.astimezone(
        timezone.utc
    ).isoformat(timespec="microseconds")


def parse_timestamp(value):

    try:

        parsed = datetime.fromisoformat(
            value.replace("Z", "+00:00")
        )

        if parsed.tzinfo is None:

            raise ValueError(
                "Timestamp must include a timezone."
            )

        return parsed.astimezone(timezone.utc)

    except (
        ValueError,
        TypeError,
        AttributeError,
        OverflowError,
    ) as exc:

        raise ValueError(
            "Use an ISO 8601 timestamp with timezone."
        ) from exc


@dataclass(frozen=True)
class TimeRange:

    start: datetime

    end: datetime

    def to_dict(self):

        return {
            "start": utc_iso(self.start),
            "end": utc_iso(self.end),
            "duration_seconds": (
                self.end - self.start
            ).total_seconds(),
        }

    def params(self):

        return (
            utc_iso(self.start),
            utc_iso(self.end),
        )


def resolve_time_range(
    start=None,
    end=None,
):

    end_time = (
        parse_timestamp(end)
        if end is not None
        else datetime.now(timezone.utc)
    )

    start_time = (
        parse_timestamp(start)
        if start is not None
        else end_time - timedelta(
            hours=DEFAULT_RANGE_HOURS
        )
    )

    if start_time >= end_time:

        raise ValueError(
            "Start time must be earlier than end time."
        )

    if (
        end_time - start_time
        > timedelta(days=MAX_RANGE_DAYS)
    ):

        raise ValueError(
            "Maximum historical range is 30 days."
        )

    return TimeRange(
        start=start_time,
        end=end_time,
    )


# ==========================================
# STATISTICAL CALCULATIONS
# ==========================================

def calculate_statistics(values):

    valid = sorted(
        value
        for value in values
        if value is not None
        and math.isfinite(value)
    )

    count = len(valid)

    if count == 0:

        return {
            "count": 0,
            "average": None,
            "minimum": None,
            "maximum": None,
            "p95": None,
        }

    # Nearest-rank percentile.

    percentile_index = (
        math.ceil(0.95 * count) - 1
    )

    return {
        "count": count,

        "average": round(
            math.fsum(valid) / count,
            4,
        ),

        "minimum": valid[0],

        "maximum": valid[-1],

        "p95": valid[percentile_index],
    }


# ==========================================
# HISTORICAL ANALYTICS
# ==========================================

class HistoryAnalytics:

    def __init__(
        self,
        path: Path = DATABASE_PATH,
    ):

        self.path = Path(path)


    # ======================================
    # RAW TELEMETRY DATA
    # ======================================

    def get_raw_samples(
        self,
        source,
        window,
        limit=500,
        offset=0,
    ):

        config = SOURCE_CONFIG[source]

        table = config["table"]

        with closing(
            connect_database(self.path)
        ) as connection:

            rows = connection.execute(
                f"""
                SELECT *
                FROM {table}

                WHERE sampled_at >= ?
                AND sampled_at < ?

                ORDER BY sampled_at ASC, id ASC

                LIMIT ?
                OFFSET ?
                """,

                (
                    *window.params(),
                    limit + 1,
                    offset,
                ),
            ).fetchall()

        has_more = len(rows) > limit

        items = [
            dict(row)
            for row in rows[:limit]
        ]

        return {

            "source": source,

            "mode": "raw",

            "range": window.to_dict(),

            "count": len(items),

            "limit": limit,

            "offset": offset,

            "has_more": has_more,

            "next_offset": (
                offset + limit
                if has_more else None
            ),

            "items": items,
        }


    # ======================================
    # AGGREGATED HISTORICAL SERIES
    # ======================================

    def get_bucketed_samples(
        self,
        source,
        window,
        max_points=300,
    ):

        config = SOURCE_CONFIG[source]

        table = config["table"]

        metrics = config["metrics"]

        anchor = math.floor(
            window.start.timestamp()
        )

        duration = (
            window.end.timestamp() - anchor
        )

        bucket_seconds = max(
            MIN_BUCKET_SECONDS,
            math.ceil(duration / max_points),
        )

        bucket_count = max(
            1,
            math.ceil(
                duration / bucket_seconds
            ),
        )

        metric_columns = []

        for metric in metrics:

            metric_columns.extend([
                f"AVG({metric}) AS {metric}",
                f"COUNT({metric}) AS {metric}_count",
            ])

        if source == "wifi":

            metric_columns.extend([
                "AVG(connected) AS connected_sample_ratio",
                "COUNT(connected) AS connected_known_count",
            ])

        metric_sql = ",\n".join(
            metric_columns
        )

        with closing(
            connect_database(self.path)
        ) as connection:

            rows = connection.execute(
                f"""
                SELECT

                    CAST((
                        CAST(strftime(
                            '%s',
                            substr(sampled_at, 1, 19)
                        ) AS INTEGER) - ?
                    ) / ? AS INTEGER)
                    AS bucket_index,

                    COUNT(*) AS sample_count,

                    COUNT(DISTINCT session_id)
                    AS session_count,

                    CASE
                        WHEN COUNT(DISTINCT session_id) = 1
                        THEN MIN(session_id)
                        ELSE NULL
                    END AS session_id,

                    MIN(sampled_at) AS first_sample_at,

                    MAX(sampled_at) AS last_sample_at,

                    {metric_sql}

                FROM {table}

                WHERE sampled_at >= ?
                AND sampled_at < ?

                GROUP BY bucket_index

                ORDER BY bucket_index ASC
                """,

                (
                    anchor,
                    bucket_seconds,
                    *window.params(),
                ),
            ).fetchall()

        buckets = {
            row["bucket_index"]: dict(row)
            for row in rows
        }

        points = []

        # Explicit empty buckets prevent missing
        # measurements from being treated as zero.

        for index in range(bucket_count):

            bucket_start = datetime.fromtimestamp(
                anchor + index * bucket_seconds,
                tz=timezone.utc,
            )

            bucket_end = min(

                bucket_start + timedelta(
                    seconds=bucket_seconds
                ),

                window.end,
            )

            row = buckets.get(index, {})

            point = {

                "timestamp": utc_iso(
                    max(
                        bucket_start,
                        window.start,
                    )
                ),

                "bucket_end": utc_iso(bucket_end),

                "sample_count": row.get(
                    "sample_count", 0
                ),

                "session_count": row.get(
                    "session_count", 0
                ),

                "session_id": row.get(
                    "session_id"
                ),

                "first_sample_at": row.get(
                    "first_sample_at"
                ),

                "last_sample_at": row.get(
                    "last_sample_at"
                ),
            }

            for metric in metrics:

                value = row.get(metric)

                point[metric] = (
                    round(value, 4)
                    if value is not None
                    else None
                )

                point[f"{metric}_count"] = (
                    row.get(
                        f"{metric}_count", 0
                    )
                )

            if source == "wifi":

                ratio = row.get(
                    "connected_sample_ratio"
                )

                point["connected_sample_ratio"] = (
                    round(ratio, 4)
                    if ratio is not None
                    else None
                )

                point["connected_known_count"] = (
                    row.get(
                        "connected_known_count",
                        0,
                    )
                )

            points.append(point)

        return {

            "source": source,

            "mode": "bucket",

            "range": window.to_dict(),

            "aggregation": "sample_average",

            "bucket_seconds": bucket_seconds,

            "count": len(points),

            "sample_count": sum(
                point["sample_count"]
                for point in points
            ),

            "points": points,
        }


    # ======================================
    # PERSISTENT ALERT HISTORY
    # ======================================

    def get_alerts(
        self,
        window,
        severity=None,
        kind=None,
        limit=100,
        offset=0,
    ):

        conditions = [
            "occurred_at >= ?",
            "occurred_at < ?",
        ]

        params = list(
            window.params()
        )

        if severity is not None:

            conditions.append(
                "severity = ?"
            )

            params.append(severity)

        if kind is not None:

            conditions.append(
                "kind = ?"
            )

            params.append(kind)

        where_sql = " AND ".join(
            conditions
        )

        with closing(
            connect_database(self.path)
        ) as connection:

            rows = connection.execute(
                f"""
                SELECT *
                FROM alert_events

                WHERE {where_sql}

                ORDER BY
                    occurred_at DESC,
                    event_id DESC

                LIMIT ?
                OFFSET ?
                """,

                (
                    *params,
                    limit + 1,
                    offset,
                ),
            ).fetchall()

        has_more = len(rows) > limit

        items = [
            dict(row)
            for row in rows[:limit]
        ]

        return {

            "range": window.to_dict(),

            "filters": {
                "severity": severity,
                "kind": kind,
            },

            "count": len(items),

            "limit": limit,

            "offset": offset,

            "has_more": has_more,

            "next_offset": (
                offset + limit
                if has_more else None
            ),

            "items": items,
        }


    # ======================================
    # NETWORK PERFORMANCE SUMMARY
    # ======================================

    def get_summary(
        self,
        window,
    ):

        metrics_summary = {}

        sample_counts = {}

        wifi_states = {
            "connected": 0,
            "disconnected": 0,
            "unknown": 0,
        }

        with closing(
            connect_database(self.path)
        ) as connection:

            # One consistent read transaction.

            connection.execute("BEGIN")

            for source, config in SOURCE_CONFIG.items():

                table = config["table"]

                metrics = config["metrics"]

                selected = list(metrics)

                if source == "wifi":

                    selected.append("connected")

                columns = ", ".join(selected)

                values = {
                    metric: []
                    for metric in metrics
                }

                row_count = 0

                rows = connection.execute(
                    f"""
                    SELECT {columns}
                    FROM {table}

                    WHERE sampled_at >= ?
                    AND sampled_at < ?
                    """,

                    window.params(),
                )

                for row in rows:

                    row_count += 1

                    for metric in metrics:

                        if row[metric] is not None:

                            values[metric].append(
                                row[metric]
                            )

                    if source == "wifi":

                        state = row["connected"]

                        if state == 1:

                            wifi_states["connected"] += 1

                        elif state == 0:

                            wifi_states["disconnected"] += 1

                        else:

                            wifi_states["unknown"] += 1

                sample_counts[source] = row_count

                metrics_summary[source] = {

                    metric: calculate_statistics(
                        values[metric]
                    )

                    for metric in metrics
                }

            alert_row = connection.execute(
                """
                SELECT

                    COUNT(*) AS total_events,

                    COUNT(DISTINCT alert_id)
                    AS unique_alerts,

                    COALESCE(SUM(
                        CASE WHEN kind = 'opened'
                        THEN 1 ELSE 0 END
                    ), 0) AS opened,

                    COALESCE(SUM(
                        CASE WHEN kind = 'opened'
                        AND severity = 'warning'
                        THEN 1 ELSE 0 END
                    ), 0) AS opened_warning,

                    COALESCE(SUM(
                        CASE WHEN kind = 'opened'
                        AND severity = 'critical'
                        THEN 1 ELSE 0 END
                    ), 0) AS opened_critical,

                    COALESCE(SUM(
                        CASE WHEN kind = 'escalated'
                        THEN 1 ELSE 0 END
                    ), 0) AS escalated,

                    COALESCE(SUM(
                        CASE WHEN kind = 'acknowledged'
                        THEN 1 ELSE 0 END
                    ), 0) AS acknowledged,

                    COALESCE(SUM(
                        CASE WHEN kind = 'recovered'
                        THEN 1 ELSE 0 END
                    ), 0) AS recovered,

                    COALESCE(SUM(
                        CASE WHEN kind = 'closed'
                        THEN 1 ELSE 0 END
                    ), 0) AS closed

                FROM alert_events

                WHERE occurred_at >= ?
                AND occurred_at < ?
                """,

                window.params(),
            ).fetchone()

            connection.commit()

        known_wifi_samples = (

            wifi_states["connected"]

            + wifi_states["disconnected"]
        )

        connected_percent = (

            round(
                wifi_states["connected"]
                / known_wifi_samples * 100,
                2,
            )

            if known_wifi_samples > 0

            else None
        )

        return {

            "range": window.to_dict(),

            "sample_counts": sample_counts,

            "traffic": metrics_summary["traffic"],

            "latency": metrics_summary["latency"],

            "wifi": {

                **metrics_summary["wifi"],

                "connection_samples": wifi_states,

                "connected_sample_percent": (
                    connected_percent
                ),
            },

            "alerts": dict(alert_row),

            "methodology": {

                "average": "arithmetic_sample_mean",

                "p95": "nearest_rank",

                "missing_values": "excluded",

                "wifi_connection": (
                    "sample_ratio_not_time_based_uptime"
                ),

                "range_boundary": "start_inclusive_end_exclusive",
            },
        }


# ==========================================
# SHARED ANALYTICS INSTANCE
# ==========================================

history_analytics = HistoryAnalytics()
