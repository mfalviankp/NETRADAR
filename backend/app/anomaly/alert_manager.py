import time
import uuid

from collections import deque

from dataclasses import dataclass

from app.anomaly.config import (
    CONSECUTIVE_VIOLATIONS,
    CONSECUTIVE_RECOVERY,
    ALERT_COOLDOWN_SECONDS,
    MAX_ALERT_EVENTS,
)

from app.anomaly.models import (
    Alert,
    Signal,
    utc_now,
)


@dataclass
class RuleState:

    violations: int = 0

    critical_samples: int = 0

    normal_samples: int = 0

    cooldown_until: float = 0.0


class AlertManager:

    def __init__(self):

        self.active: dict[str, Alert] = {}

        self.states: dict[str, RuleState] = {}

        self.events = deque(
            maxlen=MAX_ALERT_EVENTS
        )

    # ======================================
    # EVENT CREATION
    # ======================================

    def emit(
        self,
        kind: str,
        alert: Alert,
        severity: str,
        message: str,
    ):

        self.events.appendleft({

            "id": str(uuid.uuid4()),

            "alert_id": alert.id,

            "key": alert.key,

            "kind": kind,

            "title": alert.title,

            "severity": severity,

            "message": message,

            "value": alert.value,

            "unit": alert.unit,

            "timestamp": utc_now(),
        })

    # ======================================
    # INVALIDATE CONSECUTIVE COUNTERS
    # ======================================

    def invalidate(self, keys):

        for key in keys:

            state = self.states.get(key)

            if state is None:

                continue

            state.violations = 0

            state.critical_samples = 0

            state.normal_samples = 0

    # ======================================
    # CLOSE ALERT
    # ======================================

    def close_alert(
        self,
        key: str,
        recovered: bool,
        reason: str,
    ):

        alert = self.active.pop(
            key,
            None,
        )

        if alert is None:

            return

        alert.status = (
            "recovered"
            if recovered
            else "closed"
        )

        alert.ended_at = utc_now()

        alert.updated_at = alert.ended_at

        alert.end_reason = reason

        self.emit(
            kind=alert.status,
            alert=alert,
            severity="info",
            message=reason,
        )

        state = self.states.setdefault(
            key,
            RuleState(),
        )

        state.violations = 0

        state.critical_samples = 0

        state.normal_samples = 0

        state.cooldown_until = (
            time.monotonic()
            + ALERT_COOLDOWN_SECONDS
        )

    # ======================================
    # NETWORK SESSION CHANGE
    # ======================================

    def close_scope(self, excluded_keys=()):

        for key in list(self.active):

            if key in excluded_keys:

                continue

            self.close_alert(
                key,
                recovered=False,
                reason=(
                    "Previous network session ended. "
                    "Recovery was not verified."
                ),
            )

        for key in list(self.states):

            if key not in excluded_keys:

                self.states.pop(key, None)

    # ======================================
    # PROCESS DETECTOR RESULT
    # ======================================

    def process(self, signal: Signal):

        key = signal.key

        state = self.states.setdefault(
            key,
            RuleState(),
        )

        alert = self.active.get(key)

        # Missing data is not a normal sample.

        if signal.level == "unknown":

            self.invalidate([key])

            return

        # Recovery detection.

        if signal.level == "normal":

            state.violations = 0

            state.critical_samples = 0

            if alert is None:

                state.normal_samples = 0

                return

            state.normal_samples += 1

            if (
                state.normal_samples
                >= CONSECUTIVE_RECOVERY
            ):

                self.close_alert(
                    key,
                    recovered=True,
                    reason=(
                        f"{signal.title}: "
                        "normal measurements restored."
                    ),
                )

            return

        # Warning / critical observations.

        state.normal_samples = 0

        state.violations += 1

        if signal.level == "critical":

            state.critical_samples += 1

        else:

            state.critical_samples = 0

        critical_confirmed = (
            state.critical_samples
            >= CONSECUTIVE_VIOLATIONS
        )

        # Existing active alert:
        # update rather than create a duplicate.

        if alert is not None:

            alert.message = signal.message

            alert.value = signal.value

            alert.unit = signal.unit

            alert.threshold = signal.threshold

            alert.updated_at = utc_now()

            if (
                critical_confirmed
                and alert.severity != "critical"
            ):

                alert.severity = "critical"

                # Escalation requires renewed attention.

                alert.acknowledged_at = None

                self.emit(
                    kind="escalated",
                    alert=alert,
                    severity="critical",
                    message=signal.message,
                )

            return

        # Require repeated abnormal samples.

        if (
            state.violations
            < CONSECUTIVE_VIOLATIONS
        ):

            return

        severity = (
            "critical"
            if critical_confirmed
            else "warning"
        )

        # Suppress warning flapping.
        # Confirmed critical alerts bypass cooldown.

        if (
            severity == "warning"
            and time.monotonic()
            < state.cooldown_until
        ):

            return

        timestamp = utc_now()

        alert = Alert(

            id=str(uuid.uuid4()),

            key=key,

            title=signal.title,

            severity=severity,

            message=signal.message,

            value=signal.value,

            unit=signal.unit,

            threshold=signal.threshold,

            opened_at=timestamp,

            updated_at=timestamp,
        )

        self.active[key] = alert

        self.emit(
            kind="opened",
            alert=alert,
            severity=severity,
            message=signal.message,
        )

    # ======================================
    # USER ACKNOWLEDGMENT
    # ======================================

    def acknowledge(
        self,
        alert_id: str,
    ):

        for alert in self.active.values():

            if alert.id != alert_id:

                continue

            if alert.acknowledged_at is None:

                alert.acknowledged_at = utc_now()

                alert.updated_at = utc_now()

                self.emit(
                    kind="acknowledged",
                    alert=alert,
                    severity="info",
                    message="Alert acknowledged by user.",
                )

            return alert.to_dict()

        return None

    # ======================================
    # SNAPSHOT
    # ======================================

    def snapshot(self):

        active_alerts = [

            alert.to_dict()

            for alert in self.active.values()
        ]

        active_alerts.sort(

            key=lambda item: (
                item["severity"] == "critical",
                item["opened_at"],
            ),

            reverse=True,
        )

        events = [

            dict(event)

            for event in self.events
        ]

        summary = {

            "active": len(active_alerts),

            "critical": sum(
                item["severity"] == "critical"
                for item in active_alerts
            ),

            "warnings": sum(
                item["severity"] == "warning"
                for item in active_alerts
            ),

            "acknowledged": sum(
                item["acknowledged_at"] is not None
                for item in active_alerts
            ),

            "recovered": sum(
                event["kind"] == "recovered"
                for event in events
            ),

            "total_events": len(events),
        }

        return {

            "summary": summary,

            "active_alerts": active_alerts,

            "events": events,
        }
