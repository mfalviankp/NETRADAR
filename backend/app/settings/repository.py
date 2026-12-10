import json
import logging
import os
import tempfile

from pathlib import Path

from pydantic import ValidationError

from app.settings.models import (
    AppSettings,
    SETTINGS_SCHEMA_VERSION,
)


logger = logging.getLogger(__name__)


# ==========================================
# SETTINGS STORAGE CONFIGURATION
# ==========================================

PROJECT_ROOT = Path(__file__).resolve().parents[3]

CONFIG_DIR = PROJECT_ROOT / "config"

SETTINGS_PATH = CONFIG_DIR / "settings.json"


# ==========================================
# STORAGE EXCEPTIONS
# ==========================================

class SettingsStorageError(RuntimeError):

    pass


class SettingsFormatError(SettingsStorageError):

    pass


# ==========================================
# SETTINGS REPOSITORY
# ==========================================

class SettingsRepository:

    def __init__(
        self,
        path: Path = SETTINGS_PATH,
    ):

        self.path = Path(path)


    # ======================================
    # LOAD SETTINGS
    # ======================================

    def load(self) -> AppSettings | None:

        try:

            content = self.path.read_text(
                encoding="utf-8"
            )

        except FileNotFoundError:

            return None

        except UnicodeError as exc:

            raise SettingsFormatError(
                "Invalid settings file encoding."
            ) from exc

        except OSError as exc:

            raise SettingsStorageError(
                "Unable to read settings file."
            ) from exc

        try:

            payload = json.loads(content)

        except (ValueError, RecursionError) as exc:

            raise SettingsFormatError(
                "Settings file contains invalid JSON."
            ) from exc

        if not isinstance(payload, dict):

            raise SettingsFormatError(
                "Settings must contain a JSON object."
            )

        version = payload.get("schema_version")

        if (
            type(version) is not int
            or version != SETTINGS_SCHEMA_VERSION
        ):

            raise SettingsFormatError(
                "Unsupported settings schema version."
            )

        try:

            return AppSettings.model_validate(
                payload
            )

        except ValidationError as exc:

            raise SettingsFormatError(
                "Stored settings failed validation."
            ) from exc


    # ======================================
    # ATOMIC SETTINGS WRITE
    # ======================================

    def save(
        self,
        settings: AppSettings,
    ) -> Path:

        validated = AppSettings.model_validate(
            settings.model_dump()
        )

        content = (
            validated.model_dump_json(indent=4)
            + "\n"
        )

        temporary_path = None

        try:

            self.path.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            with tempfile.NamedTemporaryFile(

                mode="w",

                encoding="utf-8",

                dir=self.path.parent,

                prefix=".settings-",

                suffix=".tmp",

                delete=False,

            ) as temporary_file:

                temporary_path = Path(
                    temporary_file.name
                )

                temporary_file.write(content)

                temporary_file.flush()

                os.fsync(
                    temporary_file.fileno()
                )

            # Replace the old file only after the
            # temporary file has been written.

            os.replace(
                temporary_path,
                self.path,
            )

            return self.path

        except OSError as exc:

            raise SettingsStorageError(
                "Unable to save application settings."
            ) from exc

        finally:

            if temporary_path is not None:

                try:

                    temporary_path.unlink(
                        missing_ok=True
                    )

                except OSError:

                    logger.warning(
                        "Unable to remove temporary "
                        "settings file."
                    )
