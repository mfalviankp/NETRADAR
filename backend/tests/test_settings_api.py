import tempfile
import unittest

from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException, Request
from pydantic import ValidationError

from app.settings.models import (
    get_default_settings,
)

from app.settings.service import (
    SettingsService,
)

from app.routes.settings_routes import (
    SaveSettingsRequest,
    ResetSettingsRequest,
    require_settings_header,
    get_settings,
    get_defaults,
    save_settings,
    reset_settings,
)


class SettingsApiTests(unittest.TestCase):

    def setUp(self):

        self.temp_dir = tempfile.TemporaryDirectory()

        self.addCleanup(
            self.temp_dir.cleanup
        )

        path = (
            Path(self.temp_dir.name)
            / "settings.json"
        )

        self.service = SettingsService(path)

        patcher = patch(
            "app.routes.settings_routes.settings_service",
            self.service,
        )

        patcher.start()

        self.addCleanup(patcher.stop)


    def make_payload(
        self,
        traffic_interval=3,
        retention=30,
        confirmed=False,
    ):

        data = get_default_settings().model_dump()

        data["monitoring"][
            "traffic_interval_seconds"
        ] = traffic_interval

        data["storage"][
            "retention_days"
        ] = retention

        return SaveSettingsRequest.model_validate({
            "settings": data,
            "confirm_retention_reduction": confirmed,
        })


    def test_get_settings(self):

        self.assertEqual(
            get_settings(),
            get_default_settings(),
        )


    def test_get_defaults(self):

        self.assertEqual(
            get_defaults(),
            get_default_settings(),
        )


    def test_save_settings(self):

        result = save_settings(
            self.make_payload()
        )

        self.assertEqual(
            result.monitoring.traffic_interval_seconds,
            3,
        )

        self.assertEqual(
            get_settings(),
            result,
        )


    def test_incomplete_configuration_rejected(self):

        with self.assertRaises(ValidationError):

            SaveSettingsRequest.model_validate({
                "settings": {
                    "monitoring": {
                        "traffic_interval_seconds": 3
                    }
                }
            })


    def test_missing_action_header_rejected(self):

        request = Request({
            "type": "http",
            "headers": [],
        })

        with self.assertRaises(HTTPException) as error:

            require_settings_header(request)

        self.assertEqual(
            error.exception.status_code,
            403,
        )


    def test_valid_action_header(self):

        request = Request({
            "type": "http",
            "headers": [
                (b"x-netradar-settings", b"1")
            ],
        })

        self.assertIsNone(
            require_settings_header(request)
        )


    def test_retention_reduction_rejected(self):

        with self.assertRaises(HTTPException) as error:

            save_settings(
                self.make_payload(retention=7)
            )

        self.assertEqual(
            error.exception.status_code,
            409,
        )

        self.assertEqual(
            get_settings().storage.retention_days,
            30,
        )


    def test_confirmed_retention_reduction(self):

        result = save_settings(
            self.make_payload(
                retention=7,
                confirmed=True,
            )
        )

        self.assertEqual(
            result.storage.retention_days,
            7,
        )


    def test_unconfirmed_reset_rejected(self):

        with self.assertRaises(HTTPException) as error:

            reset_settings(
                ResetSettingsRequest(
                    confirmed=False
                )
            )

        self.assertEqual(
            error.exception.status_code,
            403,
        )


    def test_confirmed_reset(self):

        save_settings(
            self.make_payload()
        )

        result = reset_settings(
            ResetSettingsRequest(
                confirmed=True
            )
        )

        self.assertEqual(
            result,
            get_default_settings(),
        )


if __name__ == "__main__":

    unittest.main()
