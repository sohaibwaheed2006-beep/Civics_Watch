"""Alerts about natural disasters.

An official source reports an event, :func:`handle_event` decides, and
:func:`announce` tells everybody: a notice in the app at once, and an email
through :mod:`app.services.emergency_email`. No person is needed for that. An
administrator can start, correct or end an alert, and decides about the few
that the rules hold back.
"""

from __future__ import annotations

import uuid
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Sequence

from sqlalchemy import func, insert, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    AlertEmailStatus,
    AlertSource,
    EmergencyKind,
    NotificationType,
    UserRole,
)
from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError
from app.core.logging import get_logger
from app.core.security import verify_password
from app.db.base import utcnow
from app.models.emergency import EmergencyAlert, EmergencySettings
from app.models.notification import Notification
from app.models.user import User
from app.services import demo_access, emergency_ai, emergency_email, notification_service
from app.services.emergency_feeds import Event, distance_km
from app.services.emergency_guide import what_to_do

logger = get_logger(__name__)

__all__ = [
    "active_alerts",
    "announce",
    "edit_alert",
    "end_alert",
    "get_alert",
    "handle_event",
    "list_alerts",
    "practice_event",
    "require_own_password",
    "start_alert",
    "switches",
    "waiting_alerts",
]

#: Alerts one source may send by itself in a day. A faulty one must not be able
#: to send everybody email after email, and three storm warnings must not hold
#: back an earthquake.
_AUTOMATIC_PER_DAY = 3
_AUTOMATIC = (AlertSource.USGS, AlertSource.PMD, AlertSource.GDACS)

#: A second earthquake this close and this soon is an aftershock.
_AFTERSHOCK_KM = 150
_AFTERSHOCK_HOURS = 24
_CLEARLY_STRONGER = 0.5

#: The password of the example accounts, which is printed in the public code.
_EXAMPLE_PASSWORD = "Password123!"


def as_utc(value: datetime) -> datetime:
    """SQLite gives times back without their zone; they are always UTC."""
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


# ---------------------------------------------------------------------------
# Who may act
# ---------------------------------------------------------------------------
@lru_cache(maxsize=64)
def _is_example_password(password_hash: str) -> bool:
    return verify_password(_EXAMPLE_PASSWORD, password_hash)


def is_locked(settings: Settings, admin: User) -> bool:
    """Whether everybody could be this administrator."""
    return demo_access.is_shared(settings, admin) or (
        settings.is_production and _is_example_password(admin.password_hash)
    )


def require_own_password(settings: Settings, admin: User) -> None:
    """Online, keep an administrator with the example password out.

    Anybody can read that password in the public code. With it they could send
    a false alarm to every account, or read where people who called for help are.
    """
    demo_access.refuse_shared(settings, admin)
    if is_locked(settings, admin):
        raise PermissionDeniedError(
            "Your account still has the example password. Change it on your "
            "profile page first. Automatic alerts work without this."
        )


# ---------------------------------------------------------------------------
# Reading
# ---------------------------------------------------------------------------
def switches(db: Session) -> EmergencySettings:
    row = db.get(EmergencySettings, 1)
    if row is None:
        row = EmergencySettings(id=1, auto_alerts=True)
        db.add(row)
        db.flush()
    return row


def _is_active(now: datetime):
    return (
        EmergencyAlert.announced_at.is_not(None),
        EmergencyAlert.ended_at.is_(None),
        EmergencyAlert.expires_at > now,
    )


def active_alerts(db: Session) -> Sequence[EmergencyAlert]:
    """Alerts that count right now, newest first."""
    return db.scalars(
        select(EmergencyAlert)
        .where(*_is_active(utcnow()))
        .order_by(EmergencyAlert.announced_at.desc(), EmergencyAlert.id.desc())
    ).all()


def waiting_alerts(db: Session) -> Sequence[EmergencyAlert]:
    """Events the rules held back, for an administrator to decide."""
    return db.scalars(
        select(EmergencyAlert)
        .where(
            EmergencyAlert.announced_at.is_(None),
            EmergencyAlert.ended_at.is_(None),
            EmergencyAlert.expires_at > utcnow(),
        )
        .order_by(EmergencyAlert.id.desc())
    ).all()


def list_alerts(
    db: Session, *, offset: int, limit: int
) -> tuple[Sequence[EmergencyAlert], int]:
    """Every alert that was announced, newest first."""
    announced = EmergencyAlert.announced_at.is_not(None)
    total = db.scalar(select(func.count(EmergencyAlert.id)).where(announced)) or 0
    items = db.scalars(
        select(EmergencyAlert)
        .where(announced)
        .order_by(EmergencyAlert.announced_at.desc(), EmergencyAlert.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return items, total


def get_alert(db: Session, alert_id: int) -> EmergencyAlert:
    alert = db.get(EmergencyAlert, alert_id)
    if alert is None:
        raise NotFoundError("Alert not found.")
    return alert


# ---------------------------------------------------------------------------
# Deciding about an event
# ---------------------------------------------------------------------------
def _known_alert(db: Session, event: Event, now: datetime) -> EmergencyAlert | None:
    """The alert that already covers ``event``, if there is one."""
    same = db.scalars(
        select(EmergencyAlert).where(EmergencyAlert.source_id == event.source_id)
    ).first()
    if same is not None:
        return same
    if event.source == AlertSource.PRACTICE:
        return None

    recent = select(EmergencyAlert).where(
        EmergencyAlert.kind == event.kind,
        EmergencyAlert.source != AlertSource.PRACTICE,
    )
    if event.kind == EmergencyKind.EARTHQUAKE:
        since = event.issued_at - timedelta(hours=_AFTERSHOCK_HOURS)
        for alert in db.scalars(recent.where(EmergencyAlert.started_at >= since)):
            if alert.latitude is None or alert.longitude is None:
                continue
            near = distance_km(
                alert.latitude, alert.longitude, event.latitude, event.longitude
            )
            stronger = event.magnitude - (alert.magnitude or 0)
            if near <= _AFTERSHOCK_KM and stronger < _CLEARLY_STRONGER:
                return alert
        return None

    for alert in db.scalars(
        recent.where(
            EmergencyAlert.source == event.source,
            func.lower(EmergencyAlert.area) == event.area.lower(),
        ).order_by(EmergencyAlert.id.desc())
    ):
        if alert.ended_at is not None:
            # Ended by an administrator after this bulletin came out: stay quiet.
            if as_utc(alert.ended_at) >= event.issued_at:
                return alert
        elif as_utc(alert.expires_at) > now:
            # One that waits for a decision does not stand in the way of a
            # bulletin that is clear.
            if alert.announced_at is not None or event.held_because:
                return alert
    return None


def _replaced_alerts(db: Session, event: Event, now: datetime) -> list[EmergencyAlert]:
    """Older alerts about the same thing that ``event`` takes the place of."""
    replaced = []
    for alert in db.scalars(
        select(EmergencyAlert).where(
            EmergencyAlert.kind == event.kind,
            EmergencyAlert.source == event.source,
            EmergencyAlert.ended_at.is_(None),
            EmergencyAlert.expires_at > now,
        )
    ):
        if event.kind == EmergencyKind.EARTHQUAKE:
            same = (
                alert.latitude is not None
                and alert.longitude is not None
                and distance_km(
                    alert.latitude, alert.longitude, event.latitude, event.longitude
                )
                <= _AFTERSHOCK_KM
            )
        else:
            same = alert.area.lower() == event.area.lower()
        if same or event.source == AlertSource.PRACTICE:
            replaced.append(alert)
    return replaced


def _reason_to_hold(db: Session, event: Event, now: datetime) -> str | None:
    if event.held_because:
        return event.held_because
    if not switches(db).auto_alerts:
        return "Automatic alerts are switched off."
    if event.source in _AUTOMATIC:
        sent = db.scalar(
            select(func.count(EmergencyAlert.id)).where(
                EmergencyAlert.source == event.source,
                EmergencyAlert.announced_at > now - timedelta(days=1),
            )
        )
        if (sent or 0) >= _AUTOMATIC_PER_DAY:
            return (
                f"This source already sent {_AUTOMATIC_PER_DAY} alerts in the last "
                "24 hours."
            )
    return None


def handle_event(
    db: Session, settings: Settings, event: Event
) -> EmergencyAlert | None:
    """Announce an event, hold it for an administrator, or see it is known.

    Returns the new alert, or ``None`` when one already covers the event.
    Commits.
    """
    now = utcnow()
    known = _known_alert(db, event, now)
    not_clear = None
    if known is None and event.unclear:
        danger = emergency_ai.main_danger(settings, event)
        if danger is None:
            not_clear = "The bulletin does not say plainly that this is a disaster."
        elif danger != event.kind:
            event = replace(event, kind=danger)
            known = _known_alert(db, event, now)
    if known is not None:
        # The same disaster goes on: keep the alert, move its end.
        if (
            known.ended_at is None
            and event.kind != EmergencyKind.EARTHQUAKE
            and as_utc(known.expires_at) < event.expires_at
        ):
            known.expires_at = event.expires_at
            db.commit()
        return None

    hold = _reason_to_hold(db, event, now) or not_clear
    message, by_ai = emergency_ai.write_message(settings, event)

    replaced = _replaced_alerts(db, event, now)
    alert = EmergencyAlert(
        kind=event.kind,
        title=emergency_ai.alert_title(event.kind, event.area, event.magnitude),
        area=event.area,
        message=message,
        written_by_ai=by_ai,
        source=event.source,
        source_id=event.source_id,
        source_url=event.url or None,
        magnitude=event.magnitude,
        latitude=event.latitude,
        longitude=event.longitude,
        started_at=event.issued_at,
        expires_at=event.expires_at,
        held_because=hold,
    )
    db.add(alert)
    try:
        db.flush()
    except IntegrityError:
        # Another server was a moment faster.
        db.rollback()
        return None
    for old in replaced:
        _close(old, now)

    if hold is None:
        _tell_everybody(db, settings, alert, now)
    else:
        notification_service.notify_admins(
            db,
            notification_type=NotificationType.EMERGENCY_ALERT,
            title=f"Please decide: {alert.title}"[:200],
            message=f"This alert was not sent. {hold} Open Emergency to send it or drop it.",
        )
    db.commit()
    logger.info(
        "Emergency event %s: %s", event.source_id, "held" if hold else "announced"
    )
    return alert


# ---------------------------------------------------------------------------
# Telling everybody
# ---------------------------------------------------------------------------
def _notify_all(db: Session, *, title: str, message: str) -> None:
    """A notice in the app for every active account."""
    now = utcnow()
    people = db.scalars(select(User.id).where(User.is_active.is_(True))).all()
    if people:
        db.execute(
            insert(Notification),
            [
                {
                    "user_id": user_id,
                    "notification_type": NotificationType.EMERGENCY_ALERT,
                    "title": title[:200],
                    "message": message,
                    "is_read": False,
                    "created_at": now,
                }
                for user_id in people
            ],
        )


def _tell_everybody(
    db: Session, settings: Settings, alert: EmergencyAlert, now: datetime
) -> None:
    alert.announced_at = now
    _notify_all(
        db, title=alert.title, message=f"{alert.message}\n\n{what_to_do(alert.kind)}"
    )
    # Hospitals get a second notice: their work starts now.
    for user_id in db.scalars(
        select(User.id).where(
            User.is_active.is_(True),
            User.role == UserRole.WORKER,
            User.hospital_id.is_not(None),
        )
    ).all():
        notification_service.create_notification(
            db,
            user_id=user_id,
            notification_type=NotificationType.SOS,
            title="Your hospital can get calls for help now",
            message=(
                f"{alert.title}. Keep the Emergency page open. The system sends "
                "each call to the nearest hospital, and passes it on if nobody "
                f"answers in {settings.SOS_ANSWER_MINUTES} minutes."
            ),
            flush=False,
        )
    if settings.emails_enabled:
        alert.email_status = AlertEmailStatus.SENDING
        alert.email_total = emergency_email.count_recipients(db, settings)


def announce(db: Session, settings: Settings, alert: EmergencyAlert) -> EmergencyAlert:
    """Send an alert that was waiting for a decision. Commits."""
    now = utcnow()
    if alert.announced_at is not None:
        raise ConflictError("This alert was already sent.")
    if alert.ended_at is not None or as_utc(alert.expires_at) <= now:
        raise ConflictError("This alert is over.")
    _tell_everybody(db, settings, alert, now)
    db.commit()
    return alert


# ---------------------------------------------------------------------------
# An administrator corrects
# ---------------------------------------------------------------------------
def start_alert(
    db: Session,
    settings: Settings,
    *,
    actor: User,
    kind: EmergencyKind,
    area: str,
    message: str | None,
    hours: int,
) -> EmergencyAlert:
    """An alert no official source has reported (yet). Commits."""
    now = utcnow()
    alert = EmergencyAlert(
        kind=kind,
        title=emergency_ai.alert_title(kind, area),
        area=area,
        message=message or emergency_ai.plain_message(kind, area),
        source=AlertSource.ADMIN,
        created_by_id=actor.id,
        started_at=now,
        expires_at=now + timedelta(hours=hours),
    )
    db.add(alert)
    db.flush()
    _tell_everybody(db, settings, alert, now)
    db.commit()
    logger.info("Admin id=%s started alert id=%s", actor.id, alert.id)
    return alert


def edit_alert(
    db: Session, alert: EmergencyAlert, *, message: str | None, hours: int | None
) -> EmergencyAlert:
    """Correct the text, or make it last ``hours`` from now. Commits."""
    if alert.ended_at is not None:
        raise ConflictError("This alert is over.")
    if message is not None:
        alert.message = message
        alert.written_by_ai = False
    if hours is not None:
        alert.expires_at = utcnow() + timedelta(hours=hours)
    db.commit()
    return alert


def _close(alert: EmergencyAlert, now: datetime) -> None:
    alert.ended_at = now
    if alert.email_status == AlertEmailStatus.SENDING:
        alert.email_status = AlertEmailStatus.STOPPED
        alert.email_problem = "The alert ended before every email was sent."


def end_alert(db: Session, alert: EmergencyAlert) -> EmergencyAlert:
    """End an alert, or drop one that was waiting. Commits."""
    if alert.ended_at is not None:
        raise ConflictError("This alert is already over.")
    was_active = alert.announced_at is not None and as_utc(alert.expires_at) > utcnow()
    _close(alert, utcnow())
    if was_active:
        _notify_all(
            db,
            title=f"Over: {alert.title}",
            message="This alert has ended. Keep following the local authorities.",
        )
    db.commit()
    return alert


def resume_emails(db: Session, settings: Settings, alert: EmergencyAlert) -> EmergencyAlert:
    """Try the rest of the emails again now. Commits."""
    if alert.announced_at is None or alert.ended_at is not None:
        raise ConflictError("This alert is not active.")
    if not settings.emails_enabled:
        raise ConflictError("Email is not set up on this server.")
    if alert.email_status == AlertEmailStatus.DONE:
        raise ConflictError("Every email was already sent.")
    if alert.email_status == AlertEmailStatus.OFF:
        alert.email_total = emergency_email.count_recipients(db, settings)
    alert.email_status = AlertEmailStatus.SENDING
    alert.email_next_at = None
    alert.email_tries = 0
    alert.email_problem = None
    db.commit()
    return alert


# ---------------------------------------------------------------------------
# Practice
# ---------------------------------------------------------------------------
_PRACTICE: dict[EmergencyKind, tuple[str, str]] = {
    EmergencyKind.FLOOD: (
        "Punjab",
        "Flash flooding is expected in the nullahs of the rivers Ravi and Chenab, and "
        "urban flooding in Lahore, Sialkot and Gujranwala. River Ravi at Shahdara may "
        "reach high flood level.",
    ),
    EmergencyKind.CYCLONE: (
        "Coast of Sindh",
        "A tropical cyclone in the Arabian Sea is moving towards the coast of Sindh. "
        "Very strong wind, heavy rain and high waves are expected in Karachi, Thatta "
        "and Badin.",
    ),
    EmergencyKind.STORM: (
        "Upper Punjab and Islamabad",
        "Thunderstorm with strong wind, hail and heavy rain in Islamabad, Rawalpindi, "
        "Jhelum and Chakwal. The wind may damage weak roofs, walls and electric poles.",
    ),
    EmergencyKind.HEATWAVE: (
        "Sindh and southern Punjab",
        "Heatwave in Jacobabad, Sukkur, Multan and Bahawalpur. Day temperatures are "
        "likely to stay far above normal.",
    ),
    EmergencyKind.SNOW: (
        "Murree and Galliyat",
        "Heavy snowfall in Murree, Galliyat, Naran and Kaghan. Roads may be closed and "
        "visitors may be stranded.",
    ),
    EmergencyKind.LANDSLIDE: (
        "Kashmir and Gilgit-Baltistan",
        "Landslides after heavy rain in Muzaffarabad, Neelum valley, Hunza and Diamir. "
        "The Karakoram Highway may be blocked.",
    ),
    EmergencyKind.TSUNAMI: (
        "Coast of Balochistan",
        "Tsunami warning for the coast of Balochistan after a strong earthquake under "
        "the Arabian Sea. High waves may reach Gwadar, Pasni and Ormara.",
    ),
    EmergencyKind.WILDFIRE: (
        "Margalla Hills, Islamabad",
        "A large forest fire in the Margalla Hills. The wind is driving it towards the "
        "villages at the edge of the forest.",
    ),
}


def practice_event(kind: EmergencyKind) -> Event:
    """A made-up event that takes the same road as a real one."""
    now = utcnow()
    if kind == EmergencyKind.EARTHQUAKE:
        until = now + timedelta(hours=24)
        area, magnitude = "Lahore", 5.8
        facts = (
            f"An earthquake of magnitude 5.8 happened at {now + timedelta(hours=5):%H:%M} "
            "Pakistan time today, about 12 km from Lahore, 15 km deep. It was "
            "measured by the US Geological Survey."
        )
    else:
        until = now + timedelta(days=2)
        area, what = _PRACTICE[kind]
        magnitude = None
        facts = f"{what} The warning is valid until {until.day} {until:%B %Y}."
    return Event(
        kind=kind,
        source=AlertSource.PRACTICE,
        source_id=f"practice:{uuid.uuid4()}",
        area=area,
        facts=facts,
        url="",
        issued_at=now,
        expires_at=until,
        magnitude=magnitude,
        latitude=31.5204,
        longitude=74.3587,
    )
