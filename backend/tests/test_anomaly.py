import json
import time
import unittest

from app.anomaly.models import Signal

from app.anomaly.detectors import (
    detect_static,
    AdaptiveTrafficDetector,
)

from app.anomaly.alert_manager import (
    AlertManager,
)

from app.anomaly.engine import AnomalyEngine


def make_signal(level):

    return Signal(

        key="test_metric",

        title="Test Metric",

        level=level,

        message=f"Test {level}",

        value=1.0,

        unit="ms",
    )


def wifi_sample(
    bssid="02:00:00:00:00:01",
    connected=True,
):

    return {

        "status": (
            "success"
            if connected
            else "disconnected"
        ),

        "connected": connected,

        "interface": "Wi-Fi",

        "ssid": "Test-Network",

        "bssid": bssid,

        "rssi_dbm": -55,
    }


def traffic_sample(value):

    return {

        "status": "success",

        "download_mbps": value,

        "upload_mbps": value,
    }


class TestStaticDetector(unittest.TestCase):

    def test_normal_latency(self):

        result = detect_static(
            "internet_latency",
            "Internet RTT",
            30,
            "ms",
        )

        self.assertEqual(
            result.level,
            "normal",
        )

    def test_warning_boundary(self):

        result = detect_static(
            "internet_latency",
            "Internet RTT",
            100,
            "ms",
        )

        self.assertEqual(
            result.level,
            "warning",
        )

    def test_critical_boundary(self):

        result = detect_static(
            "internet_latency",
            "Internet RTT",
            200,
            "ms",
        )

        self.assertEqual(
            result.level,
            "critical",
        )

    def test_weak_signal(self):

        result = detect_static(
            "wifi_signal",
            "Wi-Fi",
            -90,
            "dBm",
        )

        self.assertEqual(
            result.level,
            "critical",
        )

    def test_missing_measurement(self):

        result = detect_static(
            "internet_latency",
            "Internet RTT",
            None,
            "ms",
        )

        self.assertEqual(
            result.level,
            "unknown",
        )


class TestAdaptiveDetector(unittest.TestCase):

    def test_warmup_and_spike(self):

        detector = AdaptiveTrafficDetector(
            "upload_spike",
            "Upload Spike",
            2.0,
        )

        for _ in range(30):

            signal, baseline = detector.evaluate(
                1.0
            )

            self.assertEqual(
                signal.level,
                "unknown",
            )

        signal, baseline = detector.evaluate(
            1.0
        )

        self.assertTrue(
            baseline["ready"]
        )

        self.assertEqual(
            signal.level,
            "normal",
        )

        previous = list(detector.samples)

        signal, baseline = detector.evaluate(
            12.0
        )

        self.assertEqual(
            signal.level,
            "critical",
        )

        # Abnormal samples must not contaminate
        # the clean traffic baseline.

        self.assertEqual(
            list(detector.samples),
            previous,
        )

    def test_invalid_values(self):

        detector = AdaptiveTrafficDetector(
            "upload_spike",
            "Upload Spike",
            2.0,
        )

        for value in (
            None,
            -1,
            float("nan"),
            float("inf"),
            True,
        ):

            signal, _ = detector.evaluate(
                value
            )

            self.assertEqual(
                signal.level,
                "unknown",
            )

        self.assertEqual(
            len(detector.samples),
            0,
        )


class TestAlertManager(unittest.TestCase):

    def setUp(self):

        self.manager = AlertManager()

    def send(self, level, count):

        for _ in range(count):

            self.manager.process(
                make_signal(level)
            )

    def test_consecutive_violations(self):

        self.send("warning", 2)

        self.assertEqual(
            len(self.manager.active),
            0,
        )

        self.send("warning", 1)

        self.assertEqual(
            len(self.manager.active),
            1,
        )

    def test_no_duplicate_alert(self):

        self.send("warning", 10)

        opened = [

            event

            for event in self.manager.events

            if event["kind"] == "opened"
        ]

        self.assertEqual(
            len(opened),
            1,
        )

    def test_acknowledge_and_escalation(self):

        self.send("warning", 3)

        alert = self.manager.active[
            "test_metric"
        ]

        result = self.manager.acknowledge(
            alert.id
        )

        self.assertIsNotNone(
            result["acknowledged_at"]
        )

        self.manager.acknowledge(
            alert.id
        )

        self.assertEqual(

            sum(
                event["kind"] == "acknowledged"
                for event in self.manager.events
            ),

            1,
        )

        self.send("critical", 3)

        self.assertEqual(
            alert.severity,
            "critical",
        )

        self.assertIsNone(
            alert.acknowledged_at
        )

    def test_recovery(self):

        self.send("warning", 3)

        self.send("normal", 2)

        self.assertEqual(
            len(self.manager.active),
            1,
        )

        self.send("normal", 1)

        self.assertEqual(
            len(self.manager.active),
            0,
        )

        self.assertEqual(
            self.manager.events[0]["kind"],
            "recovered",
        )

    def test_unknown_is_not_recovery(self):

        self.send("warning", 3)

        self.send("normal", 2)

        self.send("unknown", 1)

        self.send("normal", 2)

        self.assertEqual(
            len(self.manager.active),
            1,
        )

        self.send("normal", 1)

        self.assertEqual(
            len(self.manager.active),
            0,
        )

    def test_unknown_breaks_violations(self):

        self.send("warning", 2)

        self.send("unknown", 1)

        self.send("warning", 2)

        self.assertEqual(
            len(self.manager.active),
            0,
        )

    def test_cooldown(self):

        self.send("warning", 3)

        self.send("normal", 3)

        self.send("warning", 3)

        self.assertEqual(
            len(self.manager.active),
            0,
        )

        # Confirmed critical alert bypasses
        # the warning cooldown.

        self.send("critical", 3)

        self.assertEqual(
            len(self.manager.active),
            1,
        )


class TestAnomalyEngine(unittest.TestCase):

    def setUp(self):

        self.engine = AnomalyEngine()

        self.engine.observe(
            "wifi",
            wifi_sample(),
        )

    def observe_traffic(self, value):

        self.engine.observe(
            "traffic",
            traffic_sample(value),
            generation=self.engine.generation(),
        )

    def test_traffic_integration(self):

        for _ in range(31):

            self.observe_traffic(1.0)

        for _ in range(3):

            self.observe_traffic(20.0)

        result = self.engine.snapshot()

        self.assertEqual(
            result["summary"]["critical"],
            2,
        )

        self.assertIn(
            "upload_spike",
            self.engine.manager.active,
        )

        self.assertIn(
            "download_spike",
            self.engine.manager.active,
        )

        # Verify JSON serializability.

        json.dumps(
            result,
            allow_nan=False,
        )

    def test_network_session_change(self):

        old_generation = self.engine.generation()

        self.observe_traffic(1.0)

        self.engine.observe(
            "wifi",
            wifi_sample(
                bssid="02:00:00:00:00:02"
            ),
        )

        self.assertNotEqual(
            self.engine.generation(),
            old_generation,
        )

        # Stale result from old network session.

        self.engine.observe(
            "traffic",
            traffic_sample(99.0),
            generation=old_generation,
        )

        self.assertEqual(

            len(
                self.engine.traffic_history[
                    "upload"
                ]
            ),

            0,
        )

    def test_wifi_disconnected_and_recovered(self):

        for _ in range(3):

            self.engine.observe(
                "wifi",
                wifi_sample(connected=False),
            )

        self.assertIn(
            "network_disconnected",
            self.engine.manager.active,
        )

        for _ in range(3):

            self.engine.observe(
                "wifi",
                wifi_sample(),
            )

        self.assertNotIn(
            "network_disconnected",
            self.engine.manager.active,
        )

        self.assertEqual(
            self.engine.manager.events[0]["kind"],
            "recovered",
        )

    def test_unavailable_wifi_is_not_disconnected(self):

        for _ in range(3):

            self.engine.observe(
                "wifi",
                {
                    "status": "unavailable",
                    "connected": False,
                },
            )

        self.assertNotIn(
            "network_disconnected",
            self.engine.manager.active,
        )

    def test_stale_wifi_blocks_traffic(self):

        self.engine.last_seen["wifi"] = (
            time.monotonic() - 100
        )

        self.observe_traffic(10.0)

        self.assertEqual(

            len(
                self.engine.traffic_history[
                    "upload"
                ]
            ),

            0,
        )

    def test_gateway_no_reply_and_packet_loss(self):

        latency = {

            "status": "success",

            "gateway": {
                "status": "no_reply",
                "reachable": False,
            },

            "internet": {
                "status": "no_reply",
                "reachable": False,
                "packet_loss_percent": 100,
            },
        }

        for _ in range(3):

            self.engine.observe(
                "latency",
                latency,
                generation=self.engine.generation(),
            )

        self.assertEqual(

            self.engine.manager.active[
                "gateway_no_reply"
            ].severity,

            "warning",
        )

        self.assertEqual(

            self.engine.manager.active[
                "packet_loss"
            ].severity,

            "critical",
        )


if __name__ == "__main__":

    unittest.main(
        verbosity=2
    )
