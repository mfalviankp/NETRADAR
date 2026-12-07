from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from typing import Literal


Severity = Literal["warning", "critical"]

SignalLevel = Literal[
    "normal",
    "warning",
    "critical",
    "unknown",
]


def utc_now() -> str:

    return datetime.now(timezone.utc).isoformat()


@dataclass(frozen=True)
class Signal:

    key: str

    title: str

    level: SignalLevel

    message: str

    value: float | None = None

    unit: str = ""

    threshold: float | None = None


@dataclass
class Alert:

    id: str

    key: str

    title: str

    severity: Severity

    message: str

    value: float | None

    unit: str

    threshold: float | None

    opened_at: str

    updated_at: str

    status: str = "active"

    acknowledged_at: str | None = None

    ended_at: str | None = None

    end_reason: str | None = None

    def to_dict(self) -> dict:

        return asdict(self)
