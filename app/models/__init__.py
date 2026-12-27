"""The tables of the database, one class per table.

- ``user``, ``department``    - accounts, and the departments of the city
- ``report``                  - a reported problem, with its:
  ``report_photo``, ``status_history``, ``assignment``, ``vote``, ``review``
- ``notification``            - the notices behind the bell
- ``worker_bonus``            - "worker of the month"
- ``emergency``               - hospitals, alerts and calls for help
- ``announcement``            - news from an administrator
- ``device``                  - phones and browsers that show pop-ups
- ``email_progress``          - columns shared by alerts and announcements

Every model is imported here, so that all tables are known as soon as one of
them is used. **Add a new model to this list.** Otherwise Alembic does not see
its table. Changing a table also needs a new file in ``app/migrations``.
"""

from app.models.announcement import Announcement
from app.models.assignment import Assignment
from app.models.department import Department
from app.models.device import Device, PushKey
from app.models.emergency import (
    EmergencyAlert,
    EmergencySettings,
    Hospital,
    SosEvent,
    SosRequest,
)
from app.models.notification import Notification
from app.models.report import Report
from app.models.report_photo import ReportPhoto
from app.models.review import Review
from app.models.status_history import StatusHistory
from app.models.user import User
from app.models.vote import Vote
from app.models.worker_bonus import WorkerBonus

__all__ = [
    "Announcement",
    "Assignment",
    "Department",
    "Device",
    "EmergencyAlert",
    "EmergencySettings",
    "Hospital",
    "Notification",
    "PushKey",
    "Report",
    "ReportPhoto",
    "Review",
    "SosEvent",
    "SosRequest",
    "StatusHistory",
    "User",
    "Vote",
    "WorkerBonus",
]
