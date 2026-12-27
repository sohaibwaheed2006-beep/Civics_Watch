"""Notification creation and retrieval.

Notifications ride in the same transaction as the triggering state change,
so a committed status update always has its audit log and its notification.
"""

from __future__ import annotations

from typing import Sequence

from sqlalchemy import func, insert, not_, select, update
from sqlalchemy.orm import Session

from app.core.enums import Audience, NotificationType, UserRole
from app.core.exceptions import NotFoundError, PermissionDeniedError
from app.core.logging import get_logger
from app.db.base import utcnow
from app.models.notification import Notification
from app.models.user import DEMO_DOMAIN, User

logger = get_logger(__name__)

__all__ = [
    "belongs_to",
    "create_notification",
    "notify_admins",
    "notify_audience",
    "list_for_user",
    "count_unread",
    "mark_read",
    "mark_all_read",
]


def create_notification(
    db: Session,
    *,
    user_id: int,
    notification_type: NotificationType,
    title: str,
    message: str,
    report_id: int | None = None,
    flush: bool = True,
) -> Notification:
    """Insert a notification. Caller owns the commit."""
    notification = Notification(
        user_id=user_id,
        report_id=report_id,
        notification_type=notification_type,
        title=title,
        message=message,
    )
    db.add(notification)
    if flush:
        db.flush()
    return notification


def notify_admins(
    db: Session,
    *,
    notification_type: NotificationType,
    title: str,
    message: str,
    report_id: int | None = None,
    exclude_user_id: int | None = None,
    demo: bool | None = None,
) -> int:
    """Tell every active admin. Returns how many were told.

    Everyone who can act is told, not just the first admin on record: that one
    may be on leave. ``exclude_user_id`` leaves out the admin who caused it.
    ``demo`` tells only demo administrators, or only real ones.
    """
    stmt = select(User.id).where(
        User.role == UserRole.ADMIN, User.is_active.is_(True)
    )
    if exclude_user_id is not None:
        stmt = stmt.where(User.id != exclude_user_id)
    if demo is not None:
        is_demo = User.email.endswith(DEMO_DOMAIN)
        stmt = stmt.where(is_demo if demo else not_(is_demo))
    admin_ids = db.execute(stmt).scalars().all()
    for admin_id in admin_ids:
        create_notification(
            db,
            user_id=admin_id,
            notification_type=notification_type,
            title=title,
            message=message,
            report_id=report_id,
            flush=False,
        )
    db.flush()
    return len(admin_ids)


def belongs_to(audience: Audience) -> tuple:
    """Conditions on ``User`` for everybody in ``audience``."""
    active = User.is_active.is_(True)
    if audience == Audience.CITIZENS:
        return (active, User.role == UserRole.CITIZEN)
    if audience == Audience.WORKERS:
        return (active, User.role == UserRole.WORKER)
    return (active,)


def notify_audience(
    db: Session,
    *,
    audience: Audience,
    notification_type: NotificationType,
    title: str,
    message: str,
    announcement_id: int | None = None,
) -> int:
    """Tell many people at once. Returns how many. Caller owns the commit."""
    now = utcnow()
    people = db.scalars(select(User.id).where(*belongs_to(audience))).all()
    if people:
        db.execute(
            insert(Notification),
            [
                {
                    "user_id": user_id,
                    "notification_type": notification_type,
                    "title": title[:200],
                    "message": message,
                    "announcement_id": announcement_id,
                    "is_read": False,
                    "created_at": now,
                }
                for user_id in people
            ],
        )
    return len(people)


def list_for_user(
    db: Session,
    *,
    user: User,
    offset: int = 0,
    limit: int = 20,
    unread_only: bool = False,
) -> tuple[Sequence[Notification], int]:
    """Page of a user's notifications and the matching total count."""
    base = select(Notification).where(Notification.user_id == user.id)
    count_stmt = (
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user.id)
    )
    if unread_only:
        base = base.where(Notification.is_read.is_(False))
        count_stmt = count_stmt.where(Notification.is_read.is_(False))

    total = int(db.execute(count_stmt).scalar_one())
    items = (
        db.execute(
            base.order_by(Notification.created_at.desc(), Notification.id.desc())
            .offset(offset)
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return items, total


def count_unread(db: Session, *, user: User) -> int:
    stmt = (
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user.id, Notification.is_read.is_(False))
    )
    return int(db.execute(stmt).scalar_one())


def mark_read(
    db: Session, *, user: User, notification_id: int
) -> Notification:
    """Marks one notification as read, if it belongs to this person."""
    notification = db.get(Notification, notification_id)
    if notification is None:
        raise NotFoundError("Notification not found.")
    if notification.user_id != user.id:
        raise PermissionDeniedError(
            "You cannot modify another user's notifications."
        )
    if not notification.is_read:
        notification.is_read = True
        notification.read_at = utcnow()
        db.commit()
    return notification


def mark_all_read(db: Session, *, user: User) -> int:
    """Return the number of notifications marked read."""
    stmt = (
        update(Notification)
        .where(Notification.user_id == user.id, Notification.is_read.is_(False))
        .values(is_read=True, read_at=utcnow())
    )
    result = db.execute(stmt)
    db.commit()
    return int(result.rowcount or 0)
