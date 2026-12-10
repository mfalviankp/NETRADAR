from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)


# ==========================================
# SETTINGS SCHEMA VERSION
# ==========================================

SETTINGS_SCHEMA_VERSION = 1


# ==========================================
# BASE SETTINGS MODEL
# ==========================================

class SettingsModel(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True,
        frozen=True,
        validate_default=True,
        allow_inf_nan=False,
    )


# ==========================================
# MONITORING SETTINGS
# ==========================================

class MonitoringSettings(SettingsModel):

    traffic_interval_seconds: int = Field(
        default=1,
        ge=1,
        le=5,
    )

    wifi_interval_seconds: int = Field(
        default=5,
        ge=5,
        le=15,
    )

    latency_interval_seconds: int = Field(
        default=10,
        ge=10,
        le=30,
    )


# ==========================================
# THRESHOLD MODEL
# ==========================================

class ThresholdPair(SettingsModel):

    warning: float

    critical: float


# ==========================================
# ANOMALY DETECTION SETTINGS
# ==========================================

class AnomalySettings(SettingsModel):

    internet_latency: ThresholdPair = Field(
        default_factory=lambda: ThresholdPair(
            warning=100.0,
            critical=200.0,
        )
    )

    gateway_latency: ThresholdPair = Field(
        default_factory=lambda: ThresholdPair(
            warning=20.0,
            critical=50.0,
        )
    )

    internet_jitter: ThresholdPair = Field(
        default_factory=lambda: ThresholdPair(
            warning=30.0,
            critical=60.0,
        )
    )

    packet_loss: ThresholdPair = Field(
        default_factory=lambda: ThresholdPair(
            warning=5.0,
            critical=20.0,
        )
    )

    wifi_signal: ThresholdPair = Field(
        default_factory=lambda: ThresholdPair(
            warning=-75.0,
            critical=-85.0,
        )
    )

    adaptive_enabled: bool = True

    warning_z_score: float = Field(
        default=3.0,
        ge=1.0,
        le=10.0,
    )

    critical_z_score: float = Field(
        default=5.0,
        ge=1.0,
        le=20.0,
    )

    @model_validator(mode="after")
    def validate_thresholds(self):

        high_thresholds = (
            ("internet_latency", 0.0, 5000.0),
            ("gateway_latency", 0.0, 5000.0),
            ("internet_jitter", 0.0, 5000.0),
            ("packet_loss", 0.0, 100.0),
        )

        for name, minimum, maximum in high_thresholds:

            threshold = getattr(self, name)

            if not (
                minimum
                <= threshold.warning
                < threshold.critical
                <= maximum
            ):

                raise ValueError(
                    f"{name}: warning must be lower "
                    f"than critical, within "
                    f"{minimum} and {maximum}."
                )

        # Wi-Fi RSSI uses reversed severity direction.
        # A more negative signal is worse.

        if not (
            -120.0
            <= self.wifi_signal.critical
            < self.wifi_signal.warning
            <= -1.0
        ):

            raise ValueError(
                "wifi_signal: critical must be lower "
                "than warning, within -120 and -1 dBm."
            )

        if self.warning_z_score >= self.critical_z_score:

            raise ValueError(
                "Critical Z-score must be greater "
                "than warning Z-score."
            )

        return self


# ==========================================
# NOTIFICATION SETTINGS
# ==========================================

class NotificationSettings(SettingsModel):

    desktop_enabled: bool = False

    warning_enabled: bool = True

    critical_enabled: bool = True


# ==========================================
# STORAGE SETTINGS
# ==========================================

class StorageSettings(SettingsModel):

    retention_days: Literal[7, 14, 30] = 30


# ==========================================
# APPEARANCE SETTINGS
# ==========================================

class AppearanceSettings(SettingsModel):

    theme: Literal[
        "dark",
        "light",
        "system",
    ] = "dark"


# ==========================================
# MAIN APPLICATION SETTINGS
# ==========================================

class AppSettings(SettingsModel):

    schema_version: Literal[1] = SETTINGS_SCHEMA_VERSION

    monitoring: MonitoringSettings = Field(
        default_factory=MonitoringSettings
    )

    anomaly: AnomalySettings = Field(
        default_factory=AnomalySettings
    )

    notifications: NotificationSettings = Field(
        default_factory=NotificationSettings
    )

    storage: StorageSettings = Field(
        default_factory=StorageSettings
    )

    appearance: AppearanceSettings = Field(
        default_factory=AppearanceSettings
    )


# ==========================================
# DEFAULT SETTINGS FACTORY
# ==========================================

def get_default_settings() -> AppSettings:

    return AppSettings()
