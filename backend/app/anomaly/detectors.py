import math

from collections import deque
from statistics import mean, pstdev

from app.anomaly.config import (
    STATIC_THRESHOLDS,
    BASELINE_WINDOW,
    MIN_BASELINE_SAMPLES,
    MIN_STANDARD_DEVIATION,
    WARNING_Z_SCORE,
    CRITICAL_Z_SCORE,
)

from app.anomaly.models import Signal


# ==========================================
# NUMERIC VALIDATION
# ==========================================

def valid_number(value, minimum=None, maximum=None):

    if isinstance(value, bool):
        return None

    if not isinstance(value, (int, float)):
        return None

    value = float(value)

    if not math.isfinite(value):
        return None

    if minimum is not None and value < minimum:
        return None

    if maximum is not None and value > maximum:
        return None

    return value


# ==========================================
# DYNAMIC STATIC THRESHOLD DETECTOR
# ==========================================

def detect_static(
    key: str,
    title: str,
    value,
    unit: str,
    threshold_config=None,
) -> Signal:

    value = valid_number(value)

    if value is None:

        return Signal(
            key=key,
            title=title,
            level="unknown",
            message="Measurement unavailable.",
            unit=unit,
        )

    config = (
        STATIC_THRESHOLDS[key]
        if threshold_config is None
        else threshold_config
    )

    warning = config["warning"]
    critical = config["critical"]
    direction = config["direction"]

    if direction == "high":

        critical_hit = value >= critical
        warning_hit = value >= warning

    else:

        critical_hit = value <= critical
        warning_hit = value <= warning

    if critical_hit:

        level = "critical"
        threshold = critical

    elif warning_hit:

        level = "warning"
        threshold = warning

    else:

        level = "normal"
        threshold = warning

    return Signal(
        key=key,
        title=title,
        level=level,
        message=(
            f"{value:.2f} {unit}; "
            f"classification: {level}."
        ),
        value=value,
        unit=unit,
        threshold=threshold,
    )


# ==========================================
# ADAPTIVE TRAFFIC DETECTOR
# ==========================================

class AdaptiveTrafficDetector:

    def __init__(
        self,
        key: str,
        title: str,
        minimum_mbps: float,
        warning_z_score: float = WARNING_Z_SCORE,
        critical_z_score: float = CRITICAL_Z_SCORE,
    ):

        self.key = key
        self.title = title
        self.minimum_mbps = minimum_mbps

        self.samples = deque(
            maxlen=BASELINE_WINDOW
        )

        self.configure(
            warning_z_score,
            critical_z_score,
        )


    # ======================================
    # DYNAMIC Z-SCORE CONFIGURATION
    # ======================================

    def configure(
        self,
        warning_z_score,
        critical_z_score,
    ):

        warning = valid_number(
            warning_z_score,
            minimum=1,
            maximum=10,
        )

        critical = valid_number(
            critical_z_score,
            minimum=1,
            maximum=20,
        )

        if (
            warning is None
            or critical is None
            or warning >= critical
        ):

            raise ValueError(
                "Invalid adaptive Z-score thresholds."
            )

        self.warning_z_score = warning
        self.critical_z_score = critical


    # ======================================
    # RESET BASELINE
    # ======================================

    def reset(self):

        self.samples.clear()


    # ======================================
    # ADAPTIVE EVALUATION
    # ======================================

    def evaluate(self, raw_value):

        value = valid_number(
            raw_value,
            minimum=0,
        )

        baseline = {
            "sample_count": len(self.samples),
            "minimum_samples": MIN_BASELINE_SAMPLES,
            "ready": False,
            "mean_mbps": None,
            "std_mbps": None,
            "z_score": None,
            "warning_mbps": None,
            "critical_mbps": None,
        }

        if value is None:

            return Signal(
                key=self.key,
                title=self.title,
                level="unknown",
                message="Traffic measurement unavailable.",
                unit="Mbps",
            ), baseline

        # Warm-up period.

        if len(self.samples) < MIN_BASELINE_SAMPLES:

            self.samples.append(value)

            baseline["sample_count"] = len(
                self.samples
            )

            return Signal(
                key=self.key,
                title=self.title,
                level="unknown",
                message="Collecting baseline samples.",
                value=value,
                unit="Mbps",
            ), baseline

        # Use previous observations only.

        average = mean(self.samples)

        deviation = max(
            pstdev(self.samples),
            MIN_STANDARD_DEVIATION,
        )

        z_score = (
            value - average
        ) / deviation

        warning_threshold = max(
            self.minimum_mbps,
            average
            + self.warning_z_score * deviation,
        )

        critical_threshold = max(
            self.minimum_mbps,
            average
            + self.critical_z_score * deviation,
        )

        if value >= critical_threshold:

            level = "critical"
            threshold = critical_threshold

        elif value >= warning_threshold:

            level = "warning"
            threshold = warning_threshold

        else:

            level = "normal"
            threshold = warning_threshold

        baseline.update({
            "ready": True,
            "mean_mbps": round(average, 4),
            "std_mbps": round(deviation, 4),
            "z_score": round(z_score, 4),
            "warning_mbps": round(
                warning_threshold, 4
            ),
            "critical_mbps": round(
                critical_threshold, 4
            ),
        })

        signal = Signal(
            key=self.key,
            title=self.title,
            level=level,
            message=(
                f"Traffic {value:.2f} Mbps; "
                f"baseline {average:.2f} Mbps; "
                f"Z-score {z_score:.2f}."
            ),
            value=value,
            unit="Mbps",
            threshold=threshold,
        )

        # Prevent abnormal samples from
        # contaminating the adaptive baseline.

        if level == "normal":

            self.samples.append(value)

        return signal, baseline
