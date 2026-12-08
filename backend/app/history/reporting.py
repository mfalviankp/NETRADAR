import csv
import io

from contextlib import closing
from datetime import datetime, timezone
from tempfile import SpooledTemporaryFile
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import (
    getSampleStyleSheet,
    ParagraphStyle,
)
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from app.history.database import connect_database

from app.history.analytics import (
    history_analytics,
    utc_iso,
)


# ==========================================
# REPORT CONFIGURATION
# ==========================================

REPORT_VERSION = "0.8.0"

MAX_REPORT_EVENTS = 30

CSV_BATCH_SIZE = 2000

CSV_SPOOL_LIMIT = 4 * 1024 * 1024


METRIC_CONFIG = (
    ("traffic", "download_mbps", "Download", "Mbps"),
    ("traffic", "upload_mbps", "Upload", "Mbps"),

    ("latency", "gateway_rtt_ms", "Gateway RTT", "ms"),
    ("latency", "internet_rtt_ms", "Internet RTT", "ms"),

    ("latency", "gateway_jitter_ms", "Gateway Jitter", "ms"),
    ("latency", "internet_jitter_ms", "Internet Jitter", "ms"),

    (
        "latency",
        "gateway_packet_loss_percent",
        "Gateway Packet Loss",
        "%",
    ),
    (
        "latency",
        "packet_loss_percent",
        "Internet Packet Loss",
        "%",
    ),

    ("wifi", "rssi_dbm", "Wi-Fi RSSI", "dBm"),
    ("wifi", "signal_percent", "Wi-Fi Signal", "%"),
)


# ==========================================
# CSV DATASET ALLOWLIST
# ==========================================

CSV_DATASETS = {

    "traffic": (
        "traffic_samples",
        "sampled_at",
        (
            "id",
            "session_id",
            "sampled_at",
            "status",
            "download_mbps",
            "upload_mbps",
            "bytes_received",
            "bytes_sent",
        ),
    ),

    "latency": (
        "latency_samples",
        "sampled_at",
        (
            "id",
            "session_id",
            "sampled_at",
            "status",
            "gateway_rtt_ms",
            "internet_rtt_ms",
            "gateway_jitter_ms",
            "internet_jitter_ms",
            "gateway_packet_loss_percent",
            "packet_loss_percent",
        ),
    ),

    "wifi": (
        "wifi_samples",
        "sampled_at",
        (
            "id",
            "session_id",
            "sampled_at",
            "status",
            "connected",
            "rssi_dbm",
            "signal_percent",
        ),
    ),

    "alerts": (
        "alert_events",
        "occurred_at",
        (
            "event_id",
            "alert_id",
            "session_id",
            "occurred_at",
            "kind",
            "severity",
            "rule_key",
            "title",
            "message",
            "value",
            "unit",
        ),
    ),
}


# ==========================================
# NETWORK RECOMMENDATIONS
# ==========================================

def build_recommendations(summary):

    recommendations = []

    latency = summary["latency"]

    wifi = summary["wifi"]

    alerts = summary["alerts"]

    internet_p95 = latency[
        "internet_rtt_ms"
    ]["p95"]

    packet_loss = latency[
        "packet_loss_percent"
    ]["average"]

    rssi = wifi["rssi_dbm"]["average"]

    if (
        internet_p95 is not None
        and internet_p95 >= 100
    ):

        recommendations.append({
            "level": "warning",
            "title": "Elevated Internet Latency",
            "message": (
                "P95 of stored internet RTT samples "
                "is at least 100 ms. Compare gateway "
                "and internet latency, then investigate "
                "congestion or upstream connectivity."
            ),
        })

    if (
        packet_loss is not None
        and packet_loss >= 5
    ):

        recommendations.append({
            "level": "warning",
            "title": "Elevated Packet Loss",
            "message": (
                "Average measured ICMP packet loss "
                "is at least 5 percent. Check wireless "
                "signal quality and run diagnostics "
                "against authorized destinations."
            ),
        })

    if rssi is not None and rssi <= -75:

        recommendations.append({
            "level": "warning",
            "title": "Weak Wi-Fi Signal",
            "message": (
                "Average RSSI is -75 dBm or lower. "
                "Consider improving access point "
                "placement or checking channel usage."
            ),
        })

    if wifi["connection_samples"]["disconnected"] > 0:

        recommendations.append({
            "level": "info",
            "title": "Wi-Fi Disconnections Observed",
            "message": (
                "Disconnected Wi-Fi observations exist "
                "in the selected period. Review alert "
                "events and determine whether the "
                "disconnections were intentional."
            ),
        })

    if (
        alerts["opened_critical"] > 0
        or alerts["escalated"] > 0
    ):

        recommendations.append({
            "level": "warning",
            "title": "Critical Alert Activity",
            "message": (
                "Critical alert activity was recorded. "
                "Review the event history and correlate "
                "it with traffic and latency measurements."
            ),
        })

    if any(
        value is None
        for value in (
            internet_p95,
            packet_loss,
            rssi,
        )
    ):

        recommendations.append({
            "level": "info",
            "title": "Incomplete Measurements",
            "message": (
                "Some key measurements are unavailable. "
                "Collect additional telemetry before "
                "drawing network performance conclusions."
            ),
        })

    if not recommendations:

        recommendations.append({
            "level": "info",
            "title": "No Report Rules Triggered",
            "message": (
                "No configured report recommendation "
                "rules were triggered by the available "
                "measurements. Continue monitoring. "
                "This does not guarantee network health."
            ),
        })

    return recommendations


# ==========================================
# PERFORMANCE REPORT
# ==========================================

def build_report(
    window,
    analytics=history_analytics,
):

    summary = analytics.get_summary(window)

    alerts = analytics.get_alerts(
        window,
        limit=MAX_REPORT_EVENTS,
        offset=0,
    )

    return {

        "application": "NETRADAR",

        "version": REPORT_VERSION,

        "title": "Network Performance Report",

        "generated_at": utc_iso(
            datetime.now(timezone.utc)
        ),

        "range": window.to_dict(),

        "summary": summary,

        "recommendations": (
            build_recommendations(summary)
        ),

        "recent_events": alerts["items"],

        "recent_events_limit": MAX_REPORT_EVENTS,

        "more_events_available": alerts["has_more"],
    }


# ==========================================
# CSV FORMULA INJECTION PROTECTION
# ==========================================

def safe_csv_cell(value):

    if value is None:
        return ""

    # Only sanitize text, not numeric measurements.
    # This preserves negative RSSI values.

    if isinstance(value, str):

        stripped = value.lstrip()

        if (
            value.startswith(("\t", "\r", "\n"))
            or stripped.startswith(
                ("=", "+", "-", "@")
            )
        ):

            return "'" + value

    return value


# ==========================================
# SUMMARY CSV ROWS
# ==========================================

def summary_csv_rows(window, analytics):

    summary = analytics.get_summary(window)

    start, end = window.params()

    yield (
        "start_utc",
        "end_utc",
        "category",
        "metric",
        "unit",
        "valid_samples",
        "average",
        "minimum",
        "maximum",
        "p95",
        "value",
    )

    for source, key, label, unit in METRIC_CONFIG:

        stats = summary[source][key]

        yield (
            start,
            end,
            source,
            label,
            unit,
            stats["count"],
            stats["average"],
            stats["minimum"],
            stats["maximum"],
            stats["p95"],
            None,
        )

    for key, value in summary["alerts"].items():

        yield (
            start, end, "alerts",
            key, "count",
            None, None, None, None, None,
            value,
        )

    for key, value in (
        summary["wifi"]["connection_samples"].items()
    ):

        yield (
            start, end, "wifi",
            key + "_samples", "count",
            None, None, None, None, None,
            value,
        )

    yield (
        start, end, "wifi",
        "connected_sample_percent", "%",
        None, None, None, None, None,
        summary["wifi"]["connected_sample_percent"],
    )


# ==========================================
# CSV EXPORT GENERATOR
# ==========================================

def create_csv(
    window,
    dataset,
    analytics=history_analytics,
):

    if (
        dataset != "summary"
        and dataset not in CSV_DATASETS
    ):

        raise ValueError("Invalid CSV dataset.")

    output = SpooledTemporaryFile(
        max_size=CSV_SPOOL_LIMIT,
        mode="w+b",
    )

    # UTF-8 BOM for Excel compatibility.

    output.write(b"\xef\xbb\xbf")

    buffer = io.StringIO(newline="")

    writer = csv.writer(buffer)

    def flush_buffer():

        output.write(
            buffer.getvalue().encode("utf-8")
        )

        buffer.seek(0)
        buffer.truncate(0)

    def write_row(row):

        writer.writerow(
            safe_csv_cell(value)
            for value in row
        )

    try:

        if dataset == "summary":

            for row in summary_csv_rows(
                window,
                analytics,
            ):

                write_row(row)

            flush_buffer()

        else:

            table, time_column, columns = (
                CSV_DATASETS[dataset]
            )

            column_sql = ", ".join(columns)

            # All SQL identifiers come from
            # the internal dataset allowlist.

            sql = f"""
                SELECT {column_sql}
                FROM {table}
                WHERE {time_column} >= ?
                AND {time_column} < ?
                ORDER BY {time_column}, rowid
            """

            write_row(columns)

            flush_buffer()

            with closing(
                connect_database(analytics.path)
            ) as connection:

                cursor = connection.execute(
                    sql,
                    window.params(),
                )

                while True:

                    rows = cursor.fetchmany(
                        CSV_BATCH_SIZE
                    )

                    if not rows:
                        break

                    for row in rows:
                        write_row(row)

                    flush_buffer()

        output.seek(0)

        return output

    except Exception:

        output.close()

        raise


# ==========================================
# PDF FORMATTING
# ==========================================

def display_number(value, digits=2):

    if value is None:
        return "N/A"

    return f"{value:,.{digits}f}"


def pdf_table(rows, widths):

    table = Table(
        rows,
        colWidths=widths,
        repeatRows=1,
        hAlign="LEFT",
    )

    table.setStyle(TableStyle([

        (
            "BACKGROUND",
            (0, 0),
            (-1, 0),
            colors.HexColor("#10283F"),
        ),

        (
            "TEXTCOLOR",
            (0, 0),
            (-1, 0),
            colors.white,
        ),

        (
            "FONTNAME",
            (0, 0),
            (-1, 0),
            "Helvetica-Bold",
        ),

        (
            "FONTNAME",
            (0, 1),
            (-1, -1),
            "Helvetica",
        ),

        ("FONTSIZE", (0, 0), (-1, -1), 8),

        ("VALIGN", (0, 0), (-1, -1), "TOP"),

        ("TOPPADDING", (0, 0), (-1, -1), 8),

        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),

        (
            "ROWBACKGROUNDS",
            (0, 1),
            (-1, -1),
            [
                colors.white,
                colors.HexColor("#F1F5F9"),
            ],
        ),

        (
            "LINEBELOW",
            (0, 0),
            (-1, 0),
            0.8,
            colors.HexColor("#0891B2"),
        ),

    ]))

    return table


def pdf_footer(canvas, document):

    canvas.saveState()

    width, _ = A4

    canvas.setStrokeColor(
        colors.HexColor("#CBD5E1")
    )

    canvas.line(
        36, 40,
        width - 36, 40,
    )

    canvas.setFont("Helvetica", 8)

    canvas.setFillColor(
        colors.HexColor("#64748B")
    )

    canvas.drawString(
        36,
        26,
        f"NETRADAR v{REPORT_VERSION} | Network Observability",
    )

    canvas.drawRightString(
        width - 36,
        26,
        f"Page {document.page}",
    )

    canvas.restoreState()


# ==========================================
# PDF REPORT GENERATION
# ==========================================

def create_pdf(
    window,
    analytics=history_analytics,
):

    report = build_report(
        window,
        analytics,
    )

    summary = report["summary"]

    output = io.BytesIO()

    document = SimpleDocTemplate(

        output,

        pagesize=A4,

        rightMargin=36,

        leftMargin=36,

        topMargin=38,

        bottomMargin=54,

        title="NETRADAR Network Performance Report",

        author="NETRADAR",
    )

    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="ReportBrand",
        fontName="Helvetica-Bold",
        fontSize=24,
        leading=29,
        textColor=colors.HexColor("#0891B2"),
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name="ReportNote",
        fontName="Helvetica",
        fontSize=8,
        leading=12,
        textColor=colors.HexColor("#64748B"),
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name="ReportCell",
        fontName="Helvetica",
        fontSize=8,
        leading=11,
    ))

    story = []

    def paragraph(value, style="BodyText"):

        return Paragraph(
            escape(str(value)),
            styles[style],
        )

    def heading(value):

        story.append(Spacer(1, 12))

        story.append(
            paragraph(value, "Heading2")
        )

    # ======================================
    # REPORT HEADER
    # ======================================

    story.append(
        paragraph("NETRADAR", "ReportBrand")
    )

    story.append(
        paragraph(
            report["title"],
            "Heading1",
        )
    )

    story.append(
        paragraph(
            "Historical Network Intelligence & Observability",
            "ReportNote",
        )
    )

    story.append(
        paragraph(
            f"Generated (UTC): {report['generated_at']}"
        )
    )

    story.append(
        paragraph(
            f"Start (UTC): {report['range']['start']}"
        )
    )

    story.append(
        paragraph(
            f"End (UTC, exclusive): {report['range']['end']}"
        )
    )

    # ======================================
    # MEASUREMENT COVERAGE
    # ======================================

    heading("1. Measurement Coverage")

    counts = summary["sample_counts"]

    story.append(pdf_table(
        [
            ["Traffic samples", "Latency samples", "Wi-Fi samples"],
            [
                f"{counts['traffic']:,}",
                f"{counts['latency']:,}",
                f"{counts['wifi']:,}",
            ],
        ],
        [170, 170, 170],
    ))

    story.append(Spacer(1, 6))

    story.append(
        paragraph(
            "Only measurements retained in the local "
            "database and within the selected period "
            "are included.",
            "ReportNote",
        )
    )

    # ======================================
    # PERFORMANCE STATISTICS
    # ======================================

    heading("2. Network Performance Statistics")

    rows = [[
        "Metric",
        "Unit",
        "Average",
        "Min",
        "Max",
        "P95",
        "Samples",
    ]]

    for source, key, label, unit in METRIC_CONFIG:

        stats = summary[source][key]

        rows.append([
            label,
            unit,
            display_number(stats["average"]),
            display_number(stats["minimum"]),
            display_number(stats["maximum"]),
            display_number(stats["p95"]),
            f"{stats['count']:,}",
        ])

    story.append(pdf_table(
        rows,
        [132, 36, 65, 65, 65, 65, 82],
    ))

    story.append(Spacer(1, 6))

    story.append(
        paragraph(
            "Statistics use valid stored measurements. "
            "P95 is calculated using nearest rank. "
            "Packet loss is the mean of stored loss "
            "measurements, not a packet-weighted total.",
            "ReportNote",
        )
    )

    # ======================================
    # WIFI CONNECTION SUMMARY
    # ======================================

    heading("3. Wi-Fi Connection Analysis")

    wifi = summary["wifi"]

    states = wifi["connection_samples"]

    ratio = wifi["connected_sample_percent"]

    story.append(pdf_table(
        [
            ["Connected", "Disconnected", "Unknown", "Connected ratio"],
            [
                str(states["connected"]),
                str(states["disconnected"]),
                str(states["unknown"]),
                (
                    f"{ratio:.2f}%"
                    if ratio is not None
                    else "N/A"
                ),
            ],
        ],
        [115, 125, 115, 155],
    ))

    story.append(Spacer(1, 6))

    story.append(
        paragraph(
            "Connected ratio is based on known Wi-Fi "
            "samples. It is not a time-based uptime "
            "or service availability guarantee.",
            "ReportNote",
        )
    )

    # ======================================
    # ANOMALY SUMMARY
    # ======================================

    heading("4. Anomaly and Alert Summary")

    alerts = summary["alerts"]

    alert_rows = [["Event category", "Count"]]

    for label, key in (
        ("Unique alert IDs", "unique_alerts"),
        ("Opened alerts", "opened"),
        ("Critical opened", "opened_critical"),
        ("Warning opened", "opened_warning"),
        ("Escalated", "escalated"),
        ("Acknowledged", "acknowledged"),
        ("Recovered", "recovered"),
        ("Closed", "closed"),
        ("Total events", "total_events"),
    ):

        alert_rows.append([
            label,
            str(alerts[key]),
        ])

    story.append(pdf_table(
        alert_rows,
        [350, 160],
    ))

    # ======================================
    # RECOMMENDATIONS
    # ======================================

    heading("5. Network Recommendations")

    for item in report["recommendations"]:

        story.append(
            paragraph(
                f"{item['level'].upper()}: "
                f"{item['title']}",
                "Heading3",
            )
        )

        story.append(
            paragraph(item["message"])
        )

        story.append(Spacer(1, 4))

    # ======================================
    # RECENT ALERT EVENTS
    # ======================================

    heading("6. Recent Alert Events")

    events = report["recent_events"]

    if not events:

        story.append(
            paragraph(
                "No alert events were recorded "
                "within the selected period."
            )
        )

    else:

        event_rows = [[
            "Time (UTC)",
            "Alert",
            "Event",
            "Severity",
        ]]

        for event in events:

            timestamp = event["occurred_at"]

            event_rows.append([

                paragraph(
                    timestamp[:19].replace("T", " "),
                    "ReportCell",
                ),

                paragraph(
                    event["title"],
                    "ReportCell",
                ),

                paragraph(
                    event["kind"],
                    "ReportCell",
                ),

                paragraph(
                    event["severity"],
                    "ReportCell",
                ),
            ])

        story.append(pdf_table(
            event_rows,
            [115, 195, 110, 90],
        ))

        story.append(Spacer(1, 6))

        story.append(
            paragraph(
                f"Showing {len(events)} most recent "
                "events, up to 30. Export alert CSV "
                "for the complete retained event history.",
                "ReportNote",
            )
        )

    # ======================================
    # METHODOLOGY AND LIMITATIONS
    # ======================================

    heading("7. Methodology and Limitations")

    for note in (

        "The report summarizes stored samples across "
        "observed network sessions.",

        "Missing measurements are excluded rather "
        "than treated as zero.",

        "P95 latency represents stored RTT measurements, "
        "which may already be averages of ICMP probes.",

        "Periods without monitoring are not classified "
        "as connected or disconnected.",

        "Recommendations use heuristic thresholds "
        "and are not definitive network diagnoses.",

        "Historical anomaly events do not establish "
        "that an alert remains active or that a "
        "cyberattack occurred.",

        "History is subject to the configured "
        "data retention policy.",

    ):

        story.append(
            paragraph("- " + note)
        )

        story.append(Spacer(1, 4))

    # ======================================
    # BUILD PDF
    # ======================================

    document.build(

        story,

        onFirstPage=pdf_footer,

        onLaterPages=pdf_footer,
    )

    return output.getvalue()
