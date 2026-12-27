"""News an administrator writes: an event, a closed road, no water tomorrow.

It goes out like a disaster alert (a notice in the app, a pop-up on phones and
computers, and an email if wanted), but says nothing about emergencies.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Sequence

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import AlertEmailStatus, Audience, NotificationType
from app.core.exceptions import ConflictError, NotFoundError
from app.core.logging import get_logger
from app.db.base import utcnow
from app.models.announcement import Announcement
from app.models.notification import Notification
from app.models.user import User
from app.services.messages import emergency_email, notification_service

logger = get_logger(__name__)

__all__ = [
    "can_email",
    "count_people",
    "get_announcement",
    "list_announcements",
    "resume_emails",
    "send",
    "withdraw",
]

#: The same words again this soon are a second press on the button.
_SAME_AGAIN = timedelta(minutes=2)


def can_email(settings: Settings) -> bool:
    """Emails leave from the background loops, so those have to run."""
    return settings.emails_enabled and settings.watches_emergencies


def count_people(db: Session, audience: Audience) -> int:
    return (
        db.scalar(
            select(func.count(User.id)).where(*notification_service.belongs_to(audience))
        )
        or 0
    )


def list_announcements(
    db: Session, *, offset: int, limit: int
) -> tuple[Sequence[Announcement], int]:
    """Newest first."""
    total = db.scalar(select(func.count(Announcement.id))) or 0
    items = db.scalars(
        select(Announcement).order_by(Announcement.id.desc()).offset(offset).limit(limit)
    ).all()
    return items, total


def get_announcement(db: Session, announcement_id: int) -> Announcement:
    announcement = db.get(Announcement, announcement_id)
    if announcement is None:
        raise NotFoundError("Announcement not found.")
    return announcement


def send(
    db: Session,
    settings: Settings,
    *,
    actor: User,
    title: str,
    message: str,
    audience: Audience,
    by_email: bool,
) -> Announcement:
    """Tell everybody in ``audience`` at once. Commits."""
    now = utcnow()
    again = db.scalar(
        select(Announcement.id).where(
            Announcement.title == title,
            Announcement.message == message,
            Announcement.withdrawn_at.is_(None),
            Announcement.created_at > now - _SAME_AGAIN,
        )
    )
    if again is not None:
        raise ConflictError("This announcement was sent a moment ago.")
    if by_email and not can_email(settings):
        raise ConflictError("Email is not set up on this server.")

    announcement = Announcement(
        title=title, message=message, audience=audience, created_by_id=actor.id
    )
    db.add(announcement)
    db.flush()
    announcement.notified = notification_service.notify_audience(
        db,
        audience=audience,
        notification_type=NotificationType.ANNOUNCEMENT,
        title=title,
        message=message,
        announcement_id=announcement.id,
    )
    if by_email:
        announcement.email_status = AlertEmailStatus.SENDING
        announcement.email_total = emergency_email.count_recipients(db, settings, audience)
    db.commit()
    logger.info(
        "Admin id=%s sent announcement id=%s to %s", actor.id, announcement.id, audience.value
    )
    return announcement


def withdraw(db: Session, announcement: Announcement) -> Announcement:
    """Take it back: remove the notices and stop the emails. Commits.

    An email that has left, or a pop-up somebody has seen, stays.
    """
    if announcement.withdrawn_at is not None:
        raise ConflictError("This announcement was already taken back.")
    db.execute(
        delete(Notification).where(Notification.announcement_id == announcement.id)
    )
    announcement.withdrawn_at = utcnow()
    if announcement.email_status == AlertEmailStatus.SENDING:
        announcement.email_status = AlertEmailStatus.STOPPED
        announcement.email_problem = "Taken back before every email was sent."
    db.commit()
    return announcement


def resume_emails(
    db: Session, settings: Settings, announcement: Announcement
) -> Announcement:
    """Try the rest of the emails again now. Commits."""
    if announcement.withdrawn_at is not None:
        raise ConflictError("This announcement was taken back.")
    if announcement.email_status not in (AlertEmailStatus.SENDING, AlertEmailStatus.STOPPED):
        raise ConflictError("There are no emails left to send.")
    if not can_email(settings):
        raise ConflictError("Email is not set up on this server.")
    emergency_email.start_again(announcement)
    db.commit()
    return announcement
