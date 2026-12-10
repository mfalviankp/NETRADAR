import unittest

from app.settings.models import (
    AppSettings,
    get_default_settings,
)

from app.anomaly.engine import AnomalyEngine

from app.anomaly.config import (
    MIN_BASELINE_SAMPLES,
)

from app.anomaly.detectors import (
    detect_static,
    AdaptiveTrafficDetector,
)


class DynamicAnomalyTests(unittest.TestCase):

    def setUp(self):

        self.settings = get_default_settings()

        self.engine = AnomalyEngine(
            settings_provider=lambda: self.settings
        )

        self.observe_wifi()


    # ======================================
    # TEST UTILITIES
    # ======================================

    def update_settings(
        self,
        section,
        **changes,
    ):

        payload = self.settings.model_dump()

        payload[section].update(changes)

        self.settings = AppSettings.model_validate(
            payload
        )


    def test_freshness_covers_maximum_sampling_intervals(self):
        fields = type(self.settings.monitoring).model_fields
        for source in ("traffic", "wifi", "latency"):
            with self.subTest(source=source):
                interval = next(
                    constraint.le for constraint in fields[f"{source}_interval_seconds"].metadata
                    if hasattr(constraint, "le")
                )
                self.engine.last_seen[source] = 100.0
                self.engine.source_valid[source] = True
                self.assertTrue(self.engine.is_fresh(source, 100.0 + interval + 1))
                self.assertFalse(self.engine.is_fresh(source, 1000.0))

    def observe_wifi(self, rssi=-50):

        self.engine.observe(
            source="wifi",
            data={
                "status": "success",
                "connected": True,
                "interface": "Wi-Fi",
                "ssid": "TestNetwork",
                "bssid": "00:11:22:33:44:55",
                "rssi_dbm": rssi,
            },
        )


    def observe_latency(self, latency=150):

        self.engine.observe(
            source="latency",
            generation=self.engine.generation(),
            data={

                "status": "success",

                "gateway": {
                    "status": "success",
                    "reachable": True,
                    "latency_ms": 2,
                    "jitter_ms": 1,
                    "packet_loss_percent": 0,
                },

                "internet": {
                    "status": "success",
                    "latency_ms": latency,
                    "jitter_ms": 2,
                    "packet_loss_percent": 0,
                },
            },
        )


    def observe_traffic(self, download=10):

        self.engine.observe(
            source="traffic",
            generation=self.engine.generation(),
            data={
                "status": "success",
                "download_mbps": download,
                "upload_mbps": 0.5,
            },
        )


    def warm_up(self):

        for _ in range(MIN_BASELINE_SAMPLES):

            self.observe_traffic()


    # ======================================
    # DEFAULT DETECTOR COMPATIBILITY
    # ======================================

    def test_default_threshold(self):

        signal = detect_static(
            key="internet_latency",
            title="Internet Latency",
            value=150,
            unit="ms",
        )

        self.assertEqual(
            signal.level,
            "warning",
        )


    # ======================================
    # DYNAMIC STATIC THRESHOLD
    # ======================================

    def test_dynamic_static_threshold(self):

        for _ in range(3):

            self.observe_latency(150)

        self.assertIn(
            "internet_latency",
            self.engine.manager.active,
        )

        self.update_settings(
            "anomaly",
            internet_latency={
                "warning": 180.0,
                "critical": 250.0,
            },
        )

        self.observe_latency(150)

        self.assertNotIn(
            "internet_latency",
            self.engine.manager.active,
        )

        self.assertEqual(
            self.engine.manager.events[0]["kind"],
            "closed",
        )


    # ======================================
    # COUNTER RESET ON THRESHOLD CHANGE
    # ======================================

    def test_threshold_change_resets_counter(self):

        self.observe_latency(150)
        self.observe_latency(150)

        self.update_settings(
            "anomaly",
            internet_latency={
                "warning": 120.0,
                "critical": 200.0,
            },
        )

        self.observe_latency(150)

        self.assertNotIn(
            "internet_latency",
            self.engine.manager.active,
        )

        self.observe_latency(150)
        self.observe_latency(150)

        self.assertIn(
            "internet_latency",
            self.engine.manager.active,
        )


    # ======================================
    # WIFI LOW THRESHOLD
    # ======================================

    def test_dynamic_wifi_threshold(self):

        self.update_settings(
            "anomaly",
            wifi_signal={
                "warning": -60.0,
                "critical": -70.0,
            },
        )

        for _ in range(3):

            self.observe_wifi(rssi=-72)

        alert = self.engine.manager.active[
            "wifi_signal"
        ]

        self.assertEqual(
            alert.severity,
            "critical",
        )


    # ======================================
    # ADAPTIVE Z-SCORE CONFIGURATION
    # ======================================

    def test_dynamic_z_score_preserves_baseline(self):

        self.warm_up()

        detector = self.engine.detectors[
            "download"
        ]

        original = list(detector.samples)

        self.update_settings(
            "anomaly",
            warning_z_score=2.0,
            critical_z_score=3.0,
        )

        self.observe_traffic(10.4)

        self.assertEqual(
            list(detector.samples),
            original,
        )

        self.assertEqual(
            detector.warning_z_score,
            2.0,
        )

        self.assertEqual(
            detector.critical_z_score,
            3.0,
        )

        self.observe_traffic(10.4)
        self.observe_traffic(10.4)

        self.assertEqual(

            self.engine.manager.active[
                "download_spike"
            ].severity,

            "critical",
        )


    # ======================================
    # ADAPTIVE TOGGLE
    # ======================================

    def test_adaptive_disable_and_enable(self):

        self.warm_up()

        for _ in range(3):

            self.observe_traffic(20)

        self.assertIn(
            "download_spike",
            self.engine.manager.active,
        )

        self.update_settings(
            "anomaly",
            adaptive_enabled=False,
        )

        self.observe_traffic(100)

        self.assertNotIn(
            "download_spike",
            self.engine.manager.active,
        )

        self.assertEqual(
            len(
                self.engine.detectors[
                    "download"
                ].samples
            ),
            0,
        )

        self.observe_latency(30)

        self.assertEqual(
            self.engine.snapshot()["status"],
            "monitoring",
        )

        self.update_settings(
            "anomaly",
            adaptive_enabled=True,
        )

        self.observe_traffic(10)

        self.assertEqual(
            len(
                self.engine.detectors[
                    "download"
                ].samples
            ),
            1,
        )

        self.assertEqual(
            self.engine.snapshot()["status"],
            "warming_up",
        )


    # ======================================
    # SAMPLING INTERVAL CHANGE
    # ======================================

    def test_sampling_change_resets_baseline(self):

        self.warm_up()

        self.update_settings(
            "monitoring",
            traffic_interval_seconds=3,
        )

        self.observe_traffic(10)

        self.assertEqual(
            len(
                self.engine.detectors[
                    "download"
                ].samples
            ),
            1,
        )


    # ======================================
    # UNRELATED SETTINGS PROTECTION
    # ======================================

    def test_unrelated_settings_preserve_baseline(self):

        self.warm_up()

        for _ in range(3):

            self.observe_latency(150)

        original = list(
            self.engine.detectors[
                "download"
            ].samples
        )

        original_alert_id = (
            self.engine.manager.active[
                "internet_latency"
            ].id
        )

        self.update_settings(
            "appearance",
            theme="light",
        )

        self.observe_wifi()

        self.assertEqual(
            list(
                self.engine.detectors[
                    "download"
                ].samples
            ),
            original,
        )

        self.assertEqual(
            self.engine.manager.active[
                "internet_latency"
            ].id,
            original_alert_id,
        )


    # ======================================
    # INVALID DETECTOR CONFIGURATION
    # ======================================

    def test_invalid_z_score_rejected(self):

        detector = AdaptiveTrafficDetector(
            key="test",
            title="Test Detector",
            minimum_mbps=5.0,
        )

        with self.assertRaises(ValueError):

            detector.configure(
                warning_z_score=8.0,
                critical_z_score=3.0,
            )


if __name__ == "__main__":

    unittest.main()
