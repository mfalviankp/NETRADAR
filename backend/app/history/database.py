import sqlite3

from contextlib import closing
from pathlib import Path


# ==========================================
# DATABASE CONFIGURATION
# ==========================================

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATABASE_DIR = PROJECT_ROOT / "database"

DATABASE_PATH = DATABASE_DIR / "netradar.sqlite3"

SCHEMA_VERSION = 1

BUSY_TIMEOUT_MS = 5000


# ==========================================
# DATABASE SCHEMA
# ==========================================

SCHEMA = """

CREATE TABLE IF NOT EXISTS traffic_samples (

    id INTEGER PRIMARY KEY AUTOINCREMENT,

    session_id TEXT NOT NULL,

    sampled_at TEXT NOT NULL,

    status TEXT NOT NULL,

    download_mbps REAL,

    upload_mbps REAL,

    bytes_received INTEGER,

    bytes_sent INTEGER,

    UNIQUE(session_id, sampled_at)
);


CREATE TABLE IF NOT EXISTS latency_samples (

    id INTEGER PRIMARY KEY AUTOINCREMENT,

    session_id TEXT NOT NULL,

    sampled_at TEXT NOT NULL,

    status TEXT NOT NULL,

    gateway_rtt_ms REAL,

    internet_rtt_ms REAL,

    gateway_jitter_ms REAL,

    internet_jitter_ms REAL,

    gateway_packet_loss_percent REAL,

    packet_loss_percent REAL,

    UNIQUE(session_id, sampled_at)
);


CREATE TABLE IF NOT EXISTS wifi_samples (

    id INTEGER PRIMARY KEY AUTOINCREMENT,

    session_id TEXT NOT NULL,

    sampled_at TEXT NOT NULL,

    status TEXT NOT NULL,

    connected INTEGER CHECK (
        connected IS NULL
        OR connected IN (0, 1)
    ),

    rssi_dbm REAL,

    signal_percent REAL,

    UNIQUE(session_id, sampled_at)
);


CREATE TABLE IF NOT EXISTS alert_events (

    event_id TEXT PRIMARY KEY,

    alert_id TEXT NOT NULL,

    session_id TEXT NOT NULL,

    occurred_at TEXT NOT NULL,

    kind TEXT NOT NULL CHECK (
        kind IN (
            'opened',
            'escalated',
            'acknowledged',
            'recovered',
            'closed'
        )
    ),

    severity TEXT NOT NULL CHECK (
        severity IN (
            'warning',
            'critical',
            'info'
        )
    ),

    rule_key TEXT NOT NULL,

    title TEXT NOT NULL,

    message TEXT NOT NULL,

    value REAL,

    unit TEXT
);


-- ==========================================
-- DATABASE INDEXES
-- ==========================================

CREATE INDEX IF NOT EXISTS idx_traffic_time
ON traffic_samples(sampled_at);


CREATE INDEX IF NOT EXISTS idx_latency_time
ON latency_samples(sampled_at);


CREATE INDEX IF NOT EXISTS idx_wifi_time
ON wifi_samples(sampled_at);


CREATE INDEX IF NOT EXISTS idx_alert_time
ON alert_events(occurred_at);


CREATE INDEX IF NOT EXISTS idx_alert_id
ON alert_events(alert_id);


CREATE INDEX IF NOT EXISTS idx_alert_severity
ON alert_events(severity, occurred_at);


CREATE INDEX IF NOT EXISTS idx_alert_session
ON alert_events(session_id, occurred_at);

"""


# ==========================================
# DATABASE CONNECTION
# ==========================================

def connect_database(
    path: Path = DATABASE_PATH,
) -> sqlite3.Connection:

    path = Path(path)

    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    connection = sqlite3.connect(
        str(path),
        timeout=BUSY_TIMEOUT_MS / 1000,
    )

    try:

        connection.row_factory = sqlite3.Row

        connection.execute(
            f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}"
        )

        connection.execute(
            "PRAGMA foreign_keys = ON"
        )

        connection.execute(
            "PRAGMA synchronous = NORMAL"
        )

        return connection

    except Exception:

        connection.close()

        raise


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

def initialize_database(
    path: Path = DATABASE_PATH,
) -> Path:

    path = Path(path)

    with closing(connect_database(path)) as connection:

        journal_mode = connection.execute(
            "PRAGMA journal_mode = WAL"
        ).fetchone()[0]

        if journal_mode.lower() != "wal":

            raise RuntimeError(
                "Unable to enable SQLite WAL mode."
            )

        version = connection.execute(
            "PRAGMA user_version"
        ).fetchone()[0]

        if version not in (0, SCHEMA_VERSION):

            raise RuntimeError(
                f"Unsupported database schema version: {version}"
            )

        if version == 0:

            try:

                connection.executescript(
                    "BEGIN IMMEDIATE;\n"
                    + SCHEMA
                    + f"\nPRAGMA user_version = {SCHEMA_VERSION};"
                    + "\nCOMMIT;"
                )

            except Exception:

                connection.rollback()

                raise

    return path


# ==========================================
# DATABASE HEALTH
# ==========================================

def get_database_status(
    path: Path = DATABASE_PATH,
) -> dict:

    path = Path(path)

    if not path.is_file():

        return {
            "status": "unavailable",
            "message": "Database has not been initialized.",
        }

    with closing(connect_database(path)) as connection:

        version = connection.execute(
            "PRAGMA user_version"
        ).fetchone()[0]

        journal_mode = connection.execute(
            "PRAGMA journal_mode"
        ).fetchone()[0]

        tables = connection.execute(
            """
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name NOT LIKE 'sqlite_%'
            ORDER BY name
            """
        ).fetchall()

        table_names = [
            row["name"]
            for row in tables
        ]

        expected_tables = {
            "traffic_samples",
            "latency_samples",
            "wifi_samples",
            "alert_events",
        }

        ready = (
            version == SCHEMA_VERSION
            and expected_tables.issubset(table_names)
            and journal_mode.lower() == "wal"
        )

        return {
            "status": "ready" if ready else "degraded",
            "engine": "SQLite",
            "schema_version": version,
            "journal_mode": journal_mode,
            "database_size_bytes": path.stat().st_size,
            "tables": table_names,
        }


# ==========================================
# MANUAL INITIALIZATION
# ==========================================

if __name__ == "__main__":

    database_path = initialize_database()

    print("NETRADAR database initialized.")

    print("Database:", database_path)

    print(get_database_status())
