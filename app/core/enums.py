"""Shared enumerations.

Lives in ``core`` so that both ``app.models`` and ``app.schemas`` can import it
without either depending on the other.
"""

from __future__ import annotations

from enum import StrEnum

__all__ = [
    "UserRole",
    "ReportCategory",
    "ReportPriority",
    "ReportStatus",
    "NotificationType",
    "Audience",
    "EmergencyKind",
    "AlertSource",
    "AlertEmailStatus",
    "SosNeed",
    "SosUrgency",
    "SosStatus",
    "SosEventKind",
]


class UserRole(StrEnum):
    """The three roles the application recognises.

    A fixed set, shared with the report domain. Public registration always
    assigns :attr:`CITIZEN`; the other two are granted by an administrator.

    Stored as the string value (``"citizen"``), so the database column and the
    JSON representation are identical.
    """

    CITIZEN = "citizen"
    ADMIN = "admin"
    WORKER = "worker"


class ReportCategory(StrEnum):
    """Supported report categories.

    Keep the list closed on the API edge so the client picker is deterministic.
    New categories require a code change + migration-safe constraint update.
    """

    ROAD_DAMAGE = "road_damage"
    STREETLIGHT = "streetlight"
    GARBAGE = "garbage"
    WATER_LEAK = "water_leak"
    DRAINAGE = "drainage"
    PUBLIC_PROPERTY = "public_property"
    OTHER = "other"


class ReportPriority(StrEnum):
    """Report priority levels, ordered from low to urgent."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class ReportStatus(StrEnum):
    """Report lifecycle states."""

    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    REJECTED = "rejected"
    REOPENED = "reopened"


class NotificationType(StrEnum):
    """In-app notification kinds.

    ``REASSIGNMENT``, ``DEADLINE_WARNING`` and ``OVERDUE`` are not sent at
    present. They stay, because the database allows them.
    """

    REPORT_SUBMITTED = "report_submitted"
    STATUS_CHANGED = "status_changed"
    ASSIGNMENT = "assignment"
    REASSIGNMENT = "reassignment"
    RESOLVED = "resolved"
    REJECTED = "rejected"
    REOPENED = "reopened"
    DEADLINE_WARNING = "deadline_warning"
    OVERDUE = "overdue"
    EMERGENCY_ALERT = "emergency_alert"
    SOS = "sos"
    ANNOUNCEMENT = "announcement"


class Audience(StrEnum):
    """Who gets a message from an administrator."""

    EVERYONE = "everyone"
    CITIZENS = "citizens"
    WORKERS = "workers"


# ---------------------------------------------------------------------------
# Emergencies: alerts about natural disasters, and calls for medical help
# ---------------------------------------------------------------------------
class EmergencyKind(StrEnum):
    """Disasters the application warns about."""

    FLOOD = "flood"
    EARTHQUAKE = "earthquake"
    CYCLONE = "cyclone"
    STORM = "storm"
    HEATWAVE = "heatwave"
    SNOW = "snow"
    LANDSLIDE = "landslide"
    TSUNAMI = "tsunami"
    WILDFIRE = "wildfire"


class AlertSource(StrEnum):
    """Who said it is happening. The AI is never a source."""

    USGS = "usgs"
    PMD = "pmd"
    GDACS = "gdacs"
    ADMIN = "admin"
    PRACTICE = "practice"


class AlertEmailStatus(StrEnum):
    """How far an email to many accounts has got."""

    OFF = "off"
    SENDING = "sending"
    DONE = "done"
    STOPPED = "stopped"


class SosNeed(StrEnum):
    """What a person calling for help needs."""

    INJURED = "injured"
    ILL = "ill"
    TRAPPED = "trapped"
    OTHER = "other"


class SosUrgency(StrEnum):
    """How fast a call must be answered."""

    CRITICAL = "critical"
    HIGH = "high"
    NORMAL = "normal"


class SosStatus(StrEnum):
    """Where a call for help stands."""

    SENT = "sent"
    ACCEPTED = "accepted"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class SosEventKind(StrEnum):
    """One line in the history of a call."""

    SENT = "sent"
    GIVEN = "given"
    UNANSWERED = "unanswered"
    ACCEPTED = "accepted"
    MESSAGE = "message"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
