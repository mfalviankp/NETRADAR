import unittest
import time

from unittest.mock import (
    AsyncMock,
    patch,
)

from app.settings.models import (
    AppSettings,
)

from app.services.telemetry_service import (
    TelemetryService,
)


MODULE = "app.services.telemetry_service"


def make_settings(
    traffic=1,
    wifi=5,
    latency=10,
):

    return AppSettings.model_validate({

        "monitoring": {

            "traffic_interval_seconds": traffic,

            "wifi_interval_seconds": wifi,

            "latency_interval_seconds": latency,

        }

    })


class TelemetrySettingsTests(
    unittest.IsolatedAsyncioTestCase
):

    # ======================================
    # DYNAMIC TRAFFIC INTERVAL
    # ======================================

    async def test_dynamic_traffic_interval(self):

        service = TelemetryService()

        intervals = []

        with patch(
            MODULE + ".settings_service.get_settings",
            return_value=make_settings(traffic=1),
        ) as get_settings:

            async def wait(seconds):

                intervals.append(seconds)

                get_settings.return_value = (
                    make_settings(traffic=3)
                )

                if len(intervals) >= 2:
                    service.stop_event.set()

            with (
                patch.object(
                    service,
                    "update_wifi",
                    new_callable=AsyncMock,
                ),

                patch.object(
                    service,
                    "report_unavailable",
                ),

                patch(
                    MODULE + ".anomaly_engine.generation",
                    return_value=1,
                ),

                patch.object(
                    service,
                    "wait_interval",
                    side_effect=wait,
                ),
            ):

                await service.traffic_loop()

        self.assertEqual(
            intervals,
            [1, 3],
        )


    # ======================================
    # DYNAMIC WIFI INTERVAL
    # ======================================

    async def test_dynamic_wifi_interval(self):

        service = TelemetryService()

        service.last_wifi_check = (
            time.monotonic() - 8
        )

        with (
            patch(
                MODULE + ".settings_service.get_settings",
                return_value=make_settings(wifi=15),
            ) as get_settings,

            patch(
                MODULE + ".collect_with_alerts",
                return_value={
                    "status": "success",
                    "connected": True,
                    "interface": "Wi-Fi",
                },
            ) as collector,
        ):

            await service.update_wifi()

            collector.assert_not_called()

            get_settings.return_value = (
                make_settings(wifi=5)
            )

            await service.update_wifi()

            collector.assert_called_once()

            self.assertTrue(
                service.wifi["connected"]
            )


    # ======================================
    # DYNAMIC LATENCY INTERVAL
    # ======================================

    async def test_dynamic_latency_interval(self):

        service = TelemetryService()

        intervals = []

        with patch(
            MODULE + ".settings_service.get_settings",
            return_value=make_settings(latency=10),
        ) as get_settings:

            async def wait(seconds):

                intervals.append(seconds)

                get_settings.return_value = (
                    make_settings(latency=20)
                )

                if len(intervals) >= 2:
                    service.stop_event.set()

            with (
                patch(
                    MODULE + ".collect_with_alerts",
                    return_value={
                        "status": "success"
                    },
                ),

                patch(
                    MODULE + ".anomaly_engine.generation",
                    return_value=1,
                ),

                patch.object(
                    service,
                    "wait_interval",
                    side_effect=wait,
                ),
            ):

                await service.latency_loop()

        self.assertEqual(
            intervals,
            [10, 20],
        )


    # ======================================
    # SHUTDOWN PROTECTION
    # ======================================

    async def test_wifi_collection_skipped_after_stop(self):

        service = TelemetryService()

        service.stop_event.set()

        with patch(
            MODULE + ".collect_with_alerts"
        ) as collector:

            await service.update_wifi()

            collector.assert_not_called()


if __name__ == "__main__":

    unittest.main()
