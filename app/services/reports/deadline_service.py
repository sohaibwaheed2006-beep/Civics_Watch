"""Deadline / SLA computation.

Deadline comes from the department's ``default_sla_hours`` scaled by priority:

    urgent  -> 0.25x (very fast)
    high    -> 0.5x
    medium  -> 1.0x  (baseline)
    low     -> 2.0x

All times UTC. Pure functions - no DB access - so this is trivial to test.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from app.core.enums import ReportPriority, ReportStatus
from app.db.base import utcnow
from app.models.department import DEFAULT_SLA_HOURS, Department

__all__ = ["OPEN_STATUSES", "PRIORITY_SLA_MULTIPLIER", "compute_deadline"]


#: Multiplicative adjustment applied to the department SLA. Kept here so a
#: policy tweak is a one-line change, auditable in git.
PRIORITY_SLA_MULTIPLIER: dict[ReportPriority, float] = {
    ReportPriority.URGENT: 0.25,
    ReportPriority.HIGH: 0.5,
    ReportPriority.MEDIUM: 1.0,
    ReportPriority.LOW: 2.0,
}


#: Statuses that still count as "open" when identifying overdue reports.
OPEN_STATUSES: tuple[ReportStatus, ...] = (
    ReportStatus.SUBMITTED,
    ReportStatus.UNDER_REVIEW,
    ReportStatus.ASSIGNED,
    ReportStatus.IN_PROGRESS,
    ReportStatus.REOPENED,
)


def compute_deadline(
    *,
    priority: ReportPriority,
    department: Department | None,
    reference_time: datetime | None = None,
) -> datetime:
    """Deadline for a report with the given priority and routed department."""
    base_hours = (
        department.default_sla_hours if department is not None else DEFAULT_SLA_HOURS
    )
    multiplier = PRIORITY_SLA_MULTIPLIER.get(priority, 1.0)
    hours = max(1, int(round(base_hours * multiplier)))
    reference = reference_time or utcnow()
    return reference + timedelta(hours=hours)
