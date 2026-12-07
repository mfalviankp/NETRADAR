# ==========================================
# NETRADAR ANOMALY CONFIGURATION
# ==========================================

STATIC_THRESHOLDS = {

    "internet_latency": {
        "warning": 100.0,
        "critical": 200.0,
        "direction": "high",
    },

    "gateway_latency": {
        "warning": 20.0,
        "critical": 50.0,
        "direction": "high",
    },

    "internet_jitter": {
        "warning": 30.0,
        "critical": 60.0,
        "direction": "high",
    },

    "packet_loss": {
        "warning": 5.0,
        "critical": 20.0,
        "direction": "high",
    },

    "wifi_signal": {
        "warning": -75.0,
        "critical": -85.0,
        "direction": "low",
    },
}


# ==========================================
# ADAPTIVE TRAFFIC CONFIGURATION
# ==========================================

BASELINE_WINDOW = 60

MIN_BASELINE_SAMPLES = 30

MIN_STANDARD_DEVIATION = 0.1

WARNING_Z_SCORE = 3.0

CRITICAL_Z_SCORE = 5.0

MIN_DOWNLOAD_MBPS = 5.0

MIN_UPLOAD_MBPS = 2.0


# ==========================================
# ALERT LIFECYCLE
# ==========================================

CONSECUTIVE_VIOLATIONS = 3

CONSECUTIVE_RECOVERY = 3

ALERT_COOLDOWN_SECONDS = 30

MAX_ALERT_EVENTS = 200

MAX_TRAFFIC_POINTS = 120


# ==========================================
# TELEMETRY FRESHNESS
# ==========================================

SOURCE_MAX_AGE = {

    "wifi": 25.0,

    "traffic": 20.0,

    "latency": 90.0,
}
