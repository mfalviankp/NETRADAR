import logging
import time
import uuid

from collections import deque
from threading import RLock

from app.anomaly.config import (
    MIN_DOWNLOAD_MBPS,
    MIN_UPLOAD_MBPS,
    MAX_TRAFFIC_POINTS,
    SOURCE_MAX_AGE,
    STATIC_THRESHOLDS,
)

from app.anomaly.models import (
    Signal,
    utc_now,
)

from app.anomaly.detectors import (
    AdaptiveTrafficDetector,
    detect_static,
    valid_number,
)

from app.anomaly.alert_manager import AlertManager

from app.history.storage_service import history_storage

from app.settings.models import get_default_settings

from app.settings.service import settings_service


logger = logging.getLogger(__name__)


# ==========================================
# ANOMALY RULE KEYS
# ==========================================

TRAFFIC_KEYS = (
    "download_spike",
    "upload_spike",
)

LATENCY_KEYS = (
    "internet_latency",
    "gateway_latency",
    "internet_jitter",
    "packet_loss",
    "gateway_no_reply",
)

STATIC_KEYS = tuple(STATIC_THRESHOLDS)


# ==========================================
# ANOMALY ENGINE
# ==========================================

class AnomalyEngine:

    def __init__(
        self,
        history=None,
        settings_provider=None,
    ):

        self.lock = RLock()
        self.engine_id = str(uuid.uuid4())

        self.history = history

        self.settings_provider = settings_provider

        self.applied_settings = get_default_settings()

        self.manager = AlertManager(
            event_sink=(
                history.record_event
                if history is not None
                else None
            )
        )

        self.epoch = 0

        self.manager.session_id = (
            f"{self.engine_id}:{self.epoch}"
        )

        self.scope = None
        self.wifi_connected = None

        self.last_seen = {
            "wifi": None,
            "traffic": None,
            "latency": None,
        }

        self.source_valid = {
            "wifi": False,
            "traffic": False,
            "latency": False,
        }

        self.detectors = {

            "download": AdaptiveTrafficDetector(
                key="download_spike",
                title="Abnormal Download Traffic",
                minimum_mbps=MIN_DOWNLOAD_MBPS,
            ),

            "upload": AdaptiveTrafficDetector(
                key="upload_spike",
                title="Abnormal Upload Traffic",
                minimum_mbps=MIN_UPLOAD_MBPS,
            ),
        }

        self.baseline = {

            name: detector.evaluate(None)[1]

            for name, detector
            in self.detectors.items()
        }

        self.traffic_history = {

            "download": deque(
                maxlen=MAX_TRAFFIC_POINTS
            ),

            "upload": deque(
                maxlen=MAX_TRAFFIC_POINTS
            ),
        }


    # ======================================
    # DYNAMIC SETTINGS SYNCHRONIZATION
    # ======================================

    def synchronize_settings(self):

        if self.settings_provider is None:
            return

        current = self.settings_provider()

        previous = self.applied_settings

        if current == previous:
            return

        old_anomaly = previous.anomaly
        new_anomaly = current.anomaly

        changed_static_keys = [

            key

            for key in STATIC_KEYS

            if getattr(old_anomaly, key)
            != getattr(new_anomaly, key)
        ]

        if changed_static_keys:

            self.close_configured_rules(
                changed_static_keys,
                "Static anomaly thresholds changed. "
                "Recovery was not verified.",
            )

        z_score_changed = (

            old_anomaly.warning_z_score
            != new_anomaly.warning_z_score

            or old_anomaly.critical_z_score
            != new_anomaly.critical_z_score
        )

        adaptive_changed = (

            old_anomaly.adaptive_enabled
            != new_anomaly.adaptive_enabled
        )

        sampling_changed = (

            previous.monitoring.traffic_interval_seconds
            != current.monitoring.traffic_interval_seconds
        )

        if (
            z_score_changed
            or adaptive_changed
            or sampling_changed
        ):

            if adaptive_changed:

                reason = (
                    "Adaptive detection enabled."
                    if new_anomaly.adaptive_enabled
                    else "Adaptive detection disabled."
                )

            elif sampling_changed:

                reason = (
                    "Traffic sampling interval changed."
                )

            else:

                reason = (
                    "Adaptive Z-score thresholds changed."
                )

            self.close_configured_rules(
                TRAFFIC_KEYS,
                reason + " Recovery was not verified.",
            )

            for name, detector in self.detectors.items():

                detector.configure(
                    new_anomaly.warning_z_score,
                    new_anomaly.critical_z_score,
                )

                # Reset baseline only when the
                # sampling process changes.

                if adaptive_changed or sampling_changed:

                    detector.reset()

                # Old displayed thresholds must not
                # remain after configuration changes.

                self.baseline[name] = (
                    detector.evaluate(None)[1]
                )

            logger.info(
                "Adaptive anomaly configuration updated."
            )

        if changed_static_keys:

            logger.info(
                "Static anomaly configuration updated: %s",
                ", ".join(changed_static_keys),
            )

        self.applied_settings = current


    # ======================================
    # CONFIGURATION-BASED ALERT CLOSURE
    # ======================================

    def close_configured_rules(
        self,
        keys,
        reason,
    ):

        for key in keys:

            self.manager.close_alert(
                key=key,
                recovered=False,
                reason=reason,
            )

        self.manager.invalidate(keys)


    # ======================================
    # CURRENT STATIC THRESHOLD
    # ======================================

    def static_signal(
        self,
        key,
        title,
        value,
        unit,
    ):

        threshold = getattr(
            self.applied_settings.anomaly,
            key,
        )

        return detect_static(
            key=key,
            title=title,
            value=value,
            unit=unit,
            threshold_config={
                "warning": threshold.warning,
                "critical": threshold.critical,
                "direction": (
                    STATIC_THRESHOLDS[key]["direction"]
                ),
            },
        )


    # ======================================
    # NETWORK SESSION GENERATION
    # ======================================

    def generation(self):

        with self.lock:
            return self.epoch


    def reset_scope(self, scope):

        self.epoch += 1
        self.scope = scope

        self.manager.close_scope(
            excluded_keys=(
                "network_disconnected",
            ),
        )

        self.manager.session_id = (
            f"{self.engine_id}:{self.epoch}"
        )

        for name, detector in self.detectors.items():

            detector.reset()

            self.baseline[name] = (
                detector.evaluate(None)[1]
            )

            self.traffic_history[name].clear()

        for source in ("traffic", "latency"):

            self.last_seen[source] = None
            self.source_valid[source] = False


    # ======================================
    # SOURCE FRESHNESS
    # ======================================

    def source_age(self, source, now):

        seen = self.last_seen[source]

        if seen is None:
            return None

        return max(0.0, now - seen)


    def is_fresh(self, source, now):

        age = self.source_age(source, now)

        return (

            age is not None

            and age <= SOURCE_MAX_AGE[source]

            and self.source_valid[source]
        )


    # ======================================
    # WIFI DETECTION
    # ======================================

    def observe_wifi(self, data, gap=False):

        status = str(
            data.get("status", "")
        ).lower()

        connected = data.get("connected")

        if (
            status not in {
                "success",
                "connected",
                "disconnected",
                "partial",
            }
            or not isinstance(connected, bool)
        ):

            connected = None

        self.wifi_connected = connected

        self.source_valid["wifi"] = (
            connected is not None
        )

        scope = None

        if connected is True:

            interface = data.get("interface")
            ssid = data.get("ssid")
            bssid = data.get("bssid")

            if all(

                isinstance(value, str)
                and value.strip()

                for value in (
                    interface,
                    ssid,
                    bssid,
                )
            ):

                scope = (
                    interface.strip(),
                    ssid,
                    bssid.strip().lower(),
                )

        if (

            scope != self.scope

            or (
                gap
                and self.scope is not None
            )
        ):

            self.reset_scope(scope)

        if gap:

            self.manager.invalidate([
                "network_disconnected",
                "wifi_signal",
            ])

        # Wi-Fi connectivity rule.

        level = (

            "critical"
            if connected is False

            else "normal"
            if connected is True

            else "unknown"
        )

        message = (

            "Wi-Fi interface is disconnected."
            if connected is False

            else "Wi-Fi connection detected."
            if connected is True

            else "Wi-Fi connection status unavailable."
        )

        self.manager.process(

            Signal(
                key="network_disconnected",
                title="Wi-Fi Disconnected",
                level=level,
                message=message,
            )
        )

        # Dynamic Wi-Fi RSSI threshold.

        rssi = (

            valid_number(
                data.get("rssi_dbm"),
                minimum=-120,
                maximum=-1,
            )

            if scope is not None
            else None
        )

        self.manager.process(

            self.static_signal(
                key="wifi_signal",
                title="Weak Wi-Fi Signal",
                value=rssi,
                unit="dBm",
            )
        )


    # ======================================
    # TRAFFIC ANOMALY DETECTION
    # ======================================

    def observe_traffic(self, data):

        status = data.get("status")

        source_valid = False

        adaptive_enabled = (
            self.applied_settings.anomaly.adaptive_enabled
        )

        for direction, detector in self.detectors.items():

            value = (

                valid_number(
                    data.get(f"{direction}_mbps"),
                    minimum=0,
                )

                if status == "success"
                else None
            )

            if value is not None:
                source_valid = True

            if adaptive_enabled:

                signal, baseline = detector.evaluate(
                    value
                )

                self.manager.process(signal)

                level = signal.level

            else:

                # Keep raw telemetry visible without
                # evaluating traffic spike rules.

                _, baseline = detector.evaluate(None)

                level = "unknown"

            self.baseline[direction] = baseline

            self.traffic_history[direction].append({
                "timestamp": utc_now(),
                "value": value,
                "warning": baseline["warning_mbps"],
                "critical": baseline["critical_mbps"],
                "level": level,
            })

        self.source_valid["traffic"] = source_valid


    # ======================================
    # LATENCY & PACKET LOSS DETECTION
    # ======================================

    def observe_latency(self, data):

        gateway = data.get("gateway")
        internet = data.get("internet")

        if not isinstance(gateway, dict):
            gateway = {}

        if not isinstance(internet, dict):
            internet = {}

        gateway_status = gateway.get("status")
        internet_status = internet.get("status")

        valid_statuses = {
            "success",
            "no_reply",
        }

        self.source_valid["latency"] = (

            gateway_status in valid_statuses

            or internet_status in valid_statuses
        )

        gateway_rtt = (

            valid_number(
                gateway.get("latency_ms"),
                minimum=0,
            )

            if gateway_status == "success"
            else None
        )

        internet_rtt = (

            valid_number(
                internet.get("latency_ms"),
                minimum=0,
            )

            if internet_status == "success"
            else None
        )

        jitter = (

            valid_number(
                internet.get("jitter_ms"),
                minimum=0,
            )

            if internet_status == "success"
            else None
        )

        packet_loss = (

            valid_number(
                internet.get("packet_loss_percent"),
                minimum=0,
                maximum=100,
            )

            if internet_status in valid_statuses
            else None
        )

        metrics = (

            (
                "gateway_latency",
                "High Gateway Latency",
                gateway_rtt,
                "ms",
            ),

            (
                "internet_latency",
                "High Internet Latency",
                internet_rtt,
                "ms",
            ),

            (
                "internet_jitter",
                "High Internet Jitter",
                jitter,
                "ms",
            ),

            (
                "packet_loss",
                "Internet ICMP Packet Loss",
                packet_loss,
                "%",
            ),
        )

        for key, title, value, unit in metrics:

            self.manager.process(

                self.static_signal(
                    key=key,
                    title=title,
                    value=value,
                    unit=unit,
                )
            )

        # Gateway ICMP no-response rule.

        if gateway_status == "no_reply":

            gateway_level = "warning"

            message = (
                "Gateway did not reply to ICMP. "
                "Filtering may affect this result."
            )

        elif (

            gateway_status == "success"

            and gateway.get("reachable") is not False
        ):

            gateway_level = "normal"

            message = "Gateway ICMP reply observed."

        else:

            gateway_level = "unknown"

            message = "Gateway measurement unavailable."

        self.manager.process(

            Signal(
                key="gateway_no_reply",
                title="Gateway ICMP Not Responding",
                level=gateway_level,
                message=message,
            )
        )


    # ======================================
    # INGEST COLLECTOR RESULT
    # ======================================

    def observe(
        self,
        source: str,
        data,
        generation=None,
    ):

        if source not in SOURCE_MAX_AGE:
            return

        if not isinstance(data, dict):
            data = {}

        with self.lock:

            # Apply settings atomically before detection.

            self.synchronize_settings()

            now = time.monotonic()

            # Network session validation.

            if source != "wifi":

                if generation != self.epoch:
                    return

                if (

                    self.scope is None

                    or not self.is_fresh(
                        "wifi",
                        now,
                    )
                ):

                    return

            # Telemetry freshness validation.

            age = self.source_age(
                source,
                now,
            )

            gap = (

                age is not None

                and age > SOURCE_MAX_AGE[source]
            )

            if gap:

                if source == "traffic":

                    self.manager.invalidate(
                        TRAFFIC_KEYS
                    )

                elif source == "latency":

                    self.manager.invalidate(
                        LATENCY_KEYS
                    )

            self.last_seen[source] = now

            # Evaluate telemetry.

            if source == "wifi":

                self.observe_wifi(
                    data,
                    gap=gap,
                )

            elif source == "traffic":

                self.observe_traffic(data)

            elif source == "latency":

                self.observe_latency(data)

            # Historical persistence.

            if self.history is not None:

                try:

                    self.history.record_sample(
                        source=source,
                        session_id=(
                            f"{self.engine_id}:{self.epoch}"
                        ),
                        data=data,
                    )

                except Exception:

                    logger.exception(
                        "Unable to queue historical sample: %s",
                        source,
                    )


    # ======================================
    # ALERT ACKNOWLEDGMENT
    # ======================================

    def acknowledge(self, alert_id):

        with self.lock:

            return self.manager.acknowledge(
                alert_id
            )


    # ======================================
    # PUBLIC ENGINE SNAPSHOT
    # ======================================

    def snapshot(self):

        with self.lock:

            now = time.monotonic()

            freshness = {}

            for source in SOURCE_MAX_AGE:

                age = self.source_age(
                    source,
                    now,
                )

                freshness[source] = {

                    "age_seconds": (
                        round(age, 1)
                        if age is not None
                        else None
                    ),

                    "fresh": self.is_fresh(
                        source,
                        now,
                    ),
                }

            anomaly = self.applied_settings.anomaly

            if not freshness["wifi"]["fresh"]:

                status = "waiting_for_wifi"

            elif self.wifi_connected is False:

                status = "disconnected"

            elif self.scope is None:

                status = "degraded"

            elif not all(

                item["fresh"]
                for item in freshness.values()
            ):

                status = "degraded"

            elif (

                anomaly.adaptive_enabled

                and not all(
                    item["ready"]
                    for item in self.baseline.values()
                )
            ):

                status = "warming_up"

            else:

                status = "monitoring"

            result = {

                "engine_id": self.engine_id,

                "status": status,

                "timestamp": utc_now(),

                "network_generation": self.epoch,

                "wifi_connected": (

                    self.wifi_connected

                    if freshness["wifi"]["fresh"]
                    else None
                ),

                "freshness": freshness,

                "configuration": {

                    "adaptive_enabled": (
                        anomaly.adaptive_enabled
                    ),

                    "warning_z_score": (
                        anomaly.warning_z_score
                    ),

                    "critical_z_score": (
                        anomaly.critical_z_score
                    ),

                    "static_thresholds": {

                        key: {
                            **getattr(
                                anomaly,
                                key,
                            ).model_dump(),

                            "direction": (
                                STATIC_THRESHOLDS[key][
                                    "direction"
                                ]
                            ),
                        }

                        for key in STATIC_KEYS
                    },
                },

                "baseline": {

                    name: dict(item)

                    for name, item
                    in self.baseline.items()
                },

                "traffic_history": {

                    name: [
                        dict(point)
                        for point in history
                    ]

                    for name, history
                    in self.traffic_history.items()
                },
            }

            result.update(
                self.manager.snapshot()
            )

            return result


# ==========================================
# SHARED ENGINE INSTANCE
# ==========================================

anomaly_engine = AnomalyEngine(
    history=history_storage,
    settings_provider=settings_service.get_settings,
)


# ==========================================
# COLLECTOR INTEGRATION WRAPPER
# ==========================================

def collect_with_alerts(
    source,
    collector,
    *args,
    **kwargs,
):

    generation = anomaly_engine.generation()

    result = collector(
        *args,
        **kwargs,
    )

    try:

        anomaly_engine.observe(
            source=source,
            data=result,
            generation=generation,
        )

    except Exception:

        logger.exception(
            "Anomaly processing failed for %s",
            source,
        )

    return result
