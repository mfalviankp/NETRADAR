import logging

from threading import RLock
from pathlib import Path

from app.settings.models import (
    AppSettings,
    get_default_settings,
)

from app.settings.repository import (
    SETTINGS_PATH,
    SettingsRepository,
)


logger = logging.getLogger(__name__)


# ==========================================
# SETTINGS SERVICE
# ==========================================

class SettingsService:

    def __init__(
        self,
        path: Path = SETTINGS_PATH,
    ):

        self.repository = SettingsRepository(
            path
        )

        self.lock = RLock()

        self._settings: AppSettings | None = None


    # ======================================
    # INITIALIZATION
    # ======================================

    def initialize(self) -> AppSettings:

        with self.lock:

            if self._settings is not None:

                return self._settings

            settings = self.repository.load()

            if settings is None:

                settings = get_default_settings()

                self.repository.save(settings)

                logger.info(
                    "Default NETRADAR settings created."
                )

            self._settings = settings

            logger.info(
                "NETRADAR settings loaded."
            )

            return self._settings


    # ======================================
    # READ CURRENT SETTINGS
    # ======================================

    def get_settings(self) -> AppSettings:

        with self.lock:

            return self.initialize()


    # ======================================
    # SAVE SETTINGS
    # ======================================

    def save_settings(
        self,
        settings: AppSettings,
    ) -> AppSettings:

        validated = AppSettings.model_validate(
            settings.model_dump()
        )

        with self.lock:

            # Ensure an existing invalid file
            # is not silently overwritten.

            self.initialize()

            # Persist first, then update memory.

            self.repository.save(validated)

            self._settings = validated

            logger.info(
                "NETRADAR settings saved."
            )

            return self._settings


    # ======================================
    # RESET SETTINGS
    # ======================================

    def reset_settings(self) -> AppSettings:

        return self.save_settings(
            get_default_settings()
        )


# ==========================================
# SHARED SETTINGS INSTANCE
# ==========================================

settings_service = SettingsService()
