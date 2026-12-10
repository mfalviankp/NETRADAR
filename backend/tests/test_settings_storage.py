import unittest
import tempfile
import json

from pathlib import Path
from unittest.mock import patch

from app.settings.models import (
    AppSettings,
    get_default_settings,
)

from app.settings.repository import (
    SettingsRepository,
    SettingsStorageError,
    SettingsFormatError,
)

from app.settings.service import (
    SettingsService,
)


# ==========================================
# SETTINGS STORAGE TESTS
# ==========================================

class SettingsStorageTests(unittest.TestCase):

    def setUp(self):

        self.temp_dir = tempfile.TemporaryDirectory()

        self.addCleanup(
            self.temp_dir.cleanup
        )

        self.path = (
            Path(self.temp_dir.name)
            / "config"
            / "settings.json"
        )

        self.service = SettingsService(
            self.path
        )

        self.repository = SettingsRepository(
            self.path
        )


    def custom_settings(self):

        payload = get_default_settings().model_dump()

        payload["monitoring"][
            "traffic_interval_seconds"
        ] = 3

        payload["storage"][
            "retention_days"
        ] = 14

        return AppSettings.model_validate(
            payload
        )


    # ======================================
    # DEFAULT INITIALIZATION
    # ======================================

    def test_default_file_created(self):

        settings = self.service.initialize()

        self.assertTrue(
            self.path.is_file()
        )

        self.assertEqual(
            settings,
            get_default_settings(),
        )


    # ======================================
    # SAVE AND LOAD
    # ======================================

    def test_save_and_load(self):

        custom = self.custom_settings()

        self.service.save_settings(custom)

        loaded = self.repository.load()

        self.assertEqual(
            loaded,
            custom,
        )


    # ======================================
    # RESTART PERSISTENCE
    # ======================================

    def test_persistence_after_restart(self):

        custom = self.custom_settings()

        self.service.save_settings(custom)

        restarted = SettingsService(
            self.path
        )

        loaded = restarted.initialize()

        self.assertEqual(
            loaded.monitoring.traffic_interval_seconds,
            3,
        )

        self.assertEqual(
            loaded.storage.retention_days,
            14,
        )


    # ======================================
    # RESET TO DEFAULT
    # ======================================

    def test_reset_to_defaults(self):

        self.service.save_settings(
            self.custom_settings()
        )

        reset = self.service.reset_settings()

        self.assertEqual(
            reset,
            get_default_settings(),
        )

        self.assertEqual(
            self.repository.load(),
            get_default_settings(),
        )


    # ======================================
    # CORRUPTED JSON PROTECTION
    # ======================================

    def test_corrupted_file_preserved(self):

        self.path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        corrupted_content = "{invalid json"

        self.path.write_text(
            corrupted_content,
            encoding="utf-8",
        )

        with self.assertRaises(
            SettingsFormatError
        ):

            self.service.initialize()

        self.assertEqual(
            self.path.read_text(
                encoding="utf-8"
            ),
            corrupted_content,
        )


    # ======================================
    # INVALID CONFIGURATION PROTECTION
    # ======================================

    def test_invalid_configuration_rejected(self):

        payload = get_default_settings().model_dump()

        payload["monitoring"][
            "traffic_interval_seconds"
        ] = 0

        self.path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.path.write_text(
            json.dumps(payload),
            encoding="utf-8",
        )

        with self.assertRaises(
            SettingsFormatError
        ):

            self.service.initialize()


    # ======================================
    # SCHEMA VERSION PROTECTION
    # ======================================

    def test_unsupported_schema_rejected(self):

        payload = get_default_settings().model_dump()

        payload["schema_version"] = 999

        self.path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.path.write_text(
            json.dumps(payload),
            encoding="utf-8",
        )

        with self.assertRaises(
            SettingsFormatError
        ):

            self.service.initialize()


    # ======================================
    # ATOMIC WRITE FAILURE
    # ======================================

    def test_failed_write_preserves_settings(self):

        original = self.service.initialize()

        original_content = self.path.read_bytes()

        with patch(

            "app.settings.repository.os.replace",

            side_effect=OSError(
                "Simulated write failure"
            ),

        ):

            with self.assertRaises(
                SettingsStorageError
            ):

                self.service.save_settings(
                    self.custom_settings()
                )

        self.assertEqual(
            self.path.read_bytes(),
            original_content,
        )

        self.assertEqual(
            self.service.get_settings(),
            original,
        )

        self.assertEqual(

            list(
                self.path.parent.glob(
                    ".settings-*.tmp"
                )
            ),

            [],
        )


    # ======================================
    # TEMPORARY FILE CLEANUP
    # ======================================

    def test_no_temporary_files_remaining(self):

        self.service.save_settings(
            self.custom_settings()
        )

        temporary_files = list(

            self.path.parent.glob(
                ".settings-*.tmp"
            )

        )

        self.assertEqual(
            temporary_files,
            [],
        )


if __name__ == "__main__":

    unittest.main()
