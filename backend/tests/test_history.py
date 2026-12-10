import tempfile
import unittest

from contextlib import closing
from datetime import datetime, timezone, timedelta
from pathlib import Path

from app.history.database import (
    initialize_database,
    connect_database,
)

from app.history.repository import (
    HistoryRepository,
    prepare_traffic,
    prepare_latency,
)

from app.history.storage_service import (
    HistoryStorageService,
)

from app.anomaly.engine import AnomalyEngine


def timestamp():

    return datetime.now(timezone.utc).isoformat()


def traffic_sample():

    return {
        "status": "success",
        "download_mbps": 2.5,
        "upload_mbps": 0.5,
        "bytes_received": 10000,
        "bytes_sent": 5000,
        "timestamp": timestamp(),
    }


def wifi_sample(connected=True):

    return {
        "status": (
            "success"
            if connected
            else "disconnected"
        ),
        "connected": connected,
        "interface": "Wi-Fi",
        "ssid": "Test-Network",
        "bssid": "02:00:00:00:00:01",
        "rssi_dbm": -55,
        "signal_strength": 85,
        "timestamp": timestamp(),
    }


class TestHistoryStorage(unittest.TestCase):

    def setUp(self):

        temporary = tempfile.TemporaryDirectory()

        self.addCleanup(temporary.cleanup)

        self.path = (
            Path(temporary.name)
            / "test_netradar.sqlite3"
        )

        initialize_database(self.path)

        self.repository = HistoryRepository(
            self.path
        )

    def test_retention_uses_current_policy(self):
        policy = [14]
        storage = HistoryStorageService(self.path, retention_days=lambda: policy[0])
        expired = traffic_sample()
        expired["timestamp"] = (datetime.now(timezone.utc) - timedelta(days=10)).isoformat()
        records = [
            ("traffic", prepare_traffic("retention-test", expired)),
            ("traffic", prepare_traffic("retention-test", traffic_sample())),
        ]
        self.repository.write_batch(records)
        self.assertEqual(storage.apply_retention(), 0)
        policy[0] = 7
        self.assertEqual(storage.apply_retention(), 1)
        self.assertEqual(storage.status()["retention_days"], 7)
        self.assertEqual(self.repository.counts()["traffic_samples"], 1)

    def test_clear_removes_stored_and_queued_history(self):
        storage = HistoryStorageService(self.path)
        record = ("traffic", prepare_traffic("clear-test", traffic_sample()))
        self.repository.write_batch([record])
        storage.queue.put_nowait(record)

        result = storage.clear_history()

        self.assertEqual(result, {"deleted_records": 1, "discarded_queued_records": 1})
        self.assertEqual(storage.queue.unfinished_tasks, 0)
        self.assertEqual(sum(self.repository.counts().values()), 0)
        self.assertEqual(self.repository.write_batch([record]), 1)

    def start_storage(self):

        storage = HistoryStorageService(
            self.path
        )

        self.addCleanup(storage.stop)

        storage.start()

        return storage


    # ======================================
    # DATABASE PERSISTENCE
    # ======================================

    def test_traffic_persistence(self):

        record = prepare_traffic(
            "test-session",
            traffic_sample(),
        )

        self.repository.write_batch([
            ("traffic", record),
        ])

        # Reinitialization must preserve data.

        initialize_database(self.path)

        reopened = HistoryRepository(
            self.path
        )

        self.assertEqual(
            reopened.counts()["traffic_samples"],
            1,
        )


    # ======================================
    # DUPLICATE RECORD PROTECTION
    # ======================================

    def test_duplicate_traffic(self):

        record = prepare_traffic(
            "test-session",
            traffic_sample(),
        )

        self.repository.write_batch([
            ("traffic", record),
            ("traffic", record),
        ])

        self.assertEqual(
            self.repository.counts()[
                "traffic_samples"
            ],
            1,
        )


    # ======================================
    # NULL LATENCY VALIDATION
    # ======================================

    def test_missing_latency(self):

        data = {

            "status": "partial",

            "timestamp": timestamp(),

            "gateway": {
                "status": "no_reply",
                "packet_loss_percent": 100,
            },

            "internet": {
                "status": "unavailable",
            },
        }

        record = prepare_latency(
            "test-session",
            data,
        )

        self.repository.write_batch([
            ("latency", record),
        ])

        with closing(
            connect_database(self.path)
        ) as connection:

            row = connection.execute(
                """
                SELECT *
                FROM latency_samples
                """
            ).fetchone()

            self.assertIsNone(
                row["gateway_rtt_ms"]
            )

            self.assertIsNone(
                row["internet_rtt_ms"]
            )

            self.assertEqual(
                row["gateway_packet_loss_percent"],
                100,
            )

            self.assertIsNone(
                row["packet_loss_percent"]
            )


    # ======================================
    # BACKGROUND WRITER AND SAMPLING
    # ======================================

    def test_background_storage(self):

        storage = self.start_storage()

        accepted = storage.record_sample(
            "traffic",
            "test-session",
            traffic_sample(),
        )

        self.assertTrue(accepted)

        # Second sample within ten seconds
        # must not be stored.

        accepted = storage.record_sample(
            "traffic",
            "test-session",
            traffic_sample(),
        )

        self.assertFalse(accepted)

        # Graceful shutdown must drain the queue.

        storage.stop()

        self.assertEqual(
            self.repository.counts()[
                "traffic_samples"
            ],
            1,
        )

        self.assertEqual(
            storage.status()["dropped_records"],
            0,
        )


    # ======================================
    # ALERT LIFECYCLE PERSISTENCE
    # ======================================

    def test_alert_lifecycle_persistence(self):

        storage = self.start_storage()

        engine = AnomalyEngine(
            history=storage
        )

        engine.observe(
            "wifi",
            wifi_sample(),
        )

        for _ in range(3):

            engine.observe(
                "wifi",
                wifi_sample(connected=False),
            )

        alert = engine.manager.active[
            "network_disconnected"
        ]

        engine.acknowledge(alert.id)

        for _ in range(3):

            engine.observe(
                "wifi",
                wifi_sample(),
            )

        storage.stop()

        with closing(
            connect_database(self.path)
        ) as connection:

            events = connection.execute(
                """
                SELECT
                    alert_id,
                    session_id,
                    kind
                FROM alert_events
                ORDER BY occurred_at
                """
            ).fetchall()

            self.assertEqual(

                [event["kind"] for event in events],

                [
                    "opened",
                    "acknowledged",
                    "recovered",
                ],
            )

            self.assertEqual(
                len({
                    event["alert_id"]
                    for event in events
                }),
                1,
            )

            self.assertEqual(
                len({
                    event["session_id"]
                    for event in events
                }),
                1,
            )

            self.assertEqual(
                events[0]["alert_id"],
                alert.id,
            )

            wifi_states = connection.execute(
                """
                SELECT connected
                FROM wifi_samples
                ORDER BY id
                """
            ).fetchall()

            self.assertEqual(
                [
                    row["connected"]
                    for row in wifi_states
                ],
                [1, 0, 1],
            )


    # ======================================
    # RETENTION POLICY
    # ======================================

    def test_retention(self):

        old_data = traffic_sample()

        old_data["timestamp"] = (
            datetime.now(timezone.utc)
            - timedelta(days=31)
        ).isoformat()

        old_record = prepare_traffic(
            "old-session",
            old_data,
        )

        new_record = prepare_traffic(
            "new-session",
            traffic_sample(),
        )

        self.repository.write_batch([
            ("traffic", old_record),
            ("traffic", new_record),
        ])

        deleted = self.repository.prune(
            retention_days=30
        )

        self.assertEqual(deleted, 1)

        self.assertEqual(
            self.repository.counts()[
                "traffic_samples"
            ],
            1,
        )


if __name__ == "__main__":

    unittest.main(verbosity=2)
