"""The email about a disaster to every account, and the one with an announcement.

They go out in small batches from a background loop, not from a request. How
far one got is stored with it, so a restart, a failed try or Gmail's daily
limit only delays the rest. Nobody is skipped, and at most a few people get it
twice.

Gmail lets a normal account send to about 500 people a day, for both together.
Announcements wait until every warning is out.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Sequence
from urllib.parse import urlsplit

from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    AlertEmailStatus,
    AlertSource,
    Audience,
    EmergencyKind,
    NotificationType,
)
from app.core.logging import get_logger
from app.db.base import utcnow
from app.models.announcement import Announcement
from app.models.emergency import EmergencyAlert
from app.models.user import User
from app.services.messages import notification_service
from app.services.messages.email_service import send_email
from app.services.emergency.emergency_guide import GUIDES, HELP_TITLE, NUMBERS, SOS_HINT, what_to_do

logger = get_logger(__name__)

__all__ = ["count_recipients", "send_next_batch", "start_again"]

_Message = EmergencyAlert | Announcement

BATCH_SIZE = 20
#: How long one batch may take before another server may try it.
_CLAIM = timedelta(minutes=3)
_LIMIT_WAIT = timedelta(hours=1)
_MAX_TRIES = 10

_LIMIT_REACHED = "Gmail's daily limit is reached. The rest is sent when it opens again."


@dataclass(frozen=True, slots=True)
class _Outcome:
    """What happened to one batch."""

    #: How many people, counted from the first, need no second try.
    handled: int
    #: How many of those could not be reached (a wrong address).
    failed: int = 0
    problem: str | None = None
    at_limit: bool = False


# ---------------------------------------------------------------------------
# Who gets it
# ---------------------------------------------------------------------------
_RESERVED = ("example.com", "example.org", "example.net")
_RESERVED_ENDINGS = (".example", ".test", ".invalid", ".localhost", ".local")


def _can_receive(email: str, settings: Settings) -> bool:
    """False for the example accounts: their addresses exist nowhere, and
    emails that bounce make Gmail distrust the sender.

    On a computer of one's own nothing leaves it, so there they count.
    """
    if urlsplit(settings.FRONTEND_BASE_URL).hostname in ("localhost", "127.0.0.1"):
        return True
    domain = email.rpartition("@")[2].lower()
    return domain not in _RESERVED and not domain.endswith(_RESERVED_ENDINGS)


def count_recipients(
    db: Session, settings: Settings, audience: Audience = Audience.EVERYONE
) -> int:
    emails = db.scalars(
        select(User.email).where(*notification_service.belongs_to(audience))
    )
    return sum(_can_receive(email, settings) for email in emails)


# ---------------------------------------------------------------------------
# Sending
# ---------------------------------------------------------------------------
def start_again(message: _Message) -> None:
    """Send the emails that are left, from now on. Caller owns the commit."""
    message.email_status = AlertEmailStatus.SENDING
    message.email_next_at = None
    message.email_tries = 0
    message.email_problem = None


def _unfinished(db: Session) -> Sequence[_Message]:
    """The oldest warnings that are not out yet, or else announcements."""
    for kind in (EmergencyAlert, Announcement):
        found = db.scalars(
            select(kind)
            .where(kind.email_status == AlertEmailStatus.SENDING)
            .order_by(kind.id)
        ).all()
        if found:
            return found
    return []


def _is_over(message: _Message, now: datetime) -> bool:
    if isinstance(message, Announcement):
        return False
    expires = message.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=now.tzinfo)
    return expires <= now


def send_next_batch(db: Session, settings: Settings) -> bool:
    """Send one batch of the oldest unfinished message.

    Returns ``True`` if it is worth calling again right away.
    """
    now = utcnow()
    for message in _unfinished(db):
        # Whoever changes this row first has the batch.
        kind = type(message)
        claimed = db.execute(
            update(kind)
            .where(
                kind.id == message.id,
                kind.email_status == AlertEmailStatus.SENDING,
                or_(kind.email_next_at.is_(None), kind.email_next_at <= now),
            )
            .values(email_next_at=now + _CLAIM)
            .execution_options(synchronize_session=False)
        ).rowcount
        db.commit()
        if claimed:
            break
    else:
        return False
    db.refresh(message)
    name = f"{kind.__name__} id={message.id}"

    if _is_over(message, now):
        message.email_status = AlertEmailStatus.STOPPED
        message.email_problem = "The alert ended before every email was sent."
        db.commit()
        return True

    audience = message.audience if isinstance(message, Announcement) else Audience.EVERYONE
    batch = db.execute(
        select(User.id, User.email)
        .where(
            *notification_service.belongs_to(audience),
            User.id > message.email_last_user_id,
        )
        .order_by(User.id)
        .limit(BATCH_SIZE)
    ).all()
    if not batch:
        message.email_status = AlertEmailStatus.DONE
        message.email_next_at = None
        message.email_problem = None
        db.commit()
        logger.info("%s: emails done, %s sent", name, message.email_sent)
        return True

    people = [(user_id, email) for user_id, email in batch if _can_receive(email, settings)]
    outcome = (
        _deliver(message, [email for _, email in people], settings)
        if people
        else _Outcome(handled=0)
    )

    # It may have been ended or corrected while this batch was going out.
    db.refresh(message)
    message.email_sent += outcome.handled - outcome.failed
    message.email_failed += outcome.failed
    if outcome.handled == len(people):
        message.email_last_user_id = batch[-1].id
    elif outcome.handled:
        message.email_last_user_id = people[outcome.handled - 1][0]

    if outcome.problem is None:
        message.email_tries = 0
        message.email_next_at = None
        message.email_problem = None
        db.commit()
        return True

    logger.warning("%s: emails wait: %s", name, outcome.problem)
    message.email_problem = outcome.problem
    if outcome.at_limit:
        message.email_next_at = utcnow() + _LIMIT_WAIT
    else:
        message.email_tries = 1 if outcome.handled else message.email_tries + 1
        message.email_next_at = utcnow() + timedelta(
            minutes=min(2**message.email_tries, 15)
        )
        if message.email_tries >= _MAX_TRIES:
            message.email_status = AlertEmailStatus.STOPPED
            _tell_admins_it_stopped(db, message, outcome.problem)
    db.commit()
    return False


def _tell_admins_it_stopped(db: Session, message: _Message, problem: str) -> None:
    """The emails cannot go on by themselves: every administrator gets a notice."""
    is_news = isinstance(message, Announcement)
    notification_service.notify_admins(
        db,
        notification_type=(
            NotificationType.ANNOUNCEMENT if is_news else NotificationType.EMERGENCY_ALERT
        ),
        title=f"{'Announcement' if is_news else 'Emergency'} emails have stopped",
        message=(
            f"{message.title}: {message.email_sent} of {message.email_total} emails "
            f"were sent. {problem} Everybody got the notice in the app."
        ),
    )


def _deliver(message: _Message, emails: list[str], settings: Settings) -> _Outcome:
    """Sends one batch, in the way this server is set up for."""
    if settings.gmail_configured:
        return _deliver_through_gmail(message, emails, settings)
    sent = failed = 0
    for email in emails:
        subject, text_body, html_body = _compose(message)
        if send_email(
            to_email=email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            settings=settings,
        ):
            sent += 1
            continue
        failed += 1
        # One refused address is that address. Three and no success: the server.
        if failed == 3 and not sent:
            break
    if not sent:
        return _Outcome(0, problem="The mail server did not accept the emails.")
    return _Outcome(len(emails), failed)


def _deliver_through_gmail(
    message: _Message, emails: list[str], settings: Settings
) -> _Outcome:
    """Ask the website's function (``api/emergency-alert-email.ts``) to send."""
    import httpx  # local import, as in the AI services

    body = {
        "to": emails,
        "title": _subject(message),
        "message": message.message,
        "source": _source_line(message),
    }
    # Without these two the function sends a plain notice, not a warning.
    if isinstance(message, EmergencyAlert):
        body["advice"] = GUIDES[EmergencyKind(message.kind)].precautions
        body["numbers"] = [asdict(entry) for entry in NUMBERS]
    try:
        response = httpx.post(
            f"{settings.FRONTEND_BASE_URL}/api/emergency-alert-email",
            headers={
                "Authorization": f"Bearer {settings.PASSWORD_RESET_EMAIL_SECRET.strip()}"
            },
            json=body,
            timeout=90,
        )
        response.raise_for_status()
        answer = response.json()
        handled, failed = int(answer["handled"]), int(answer["failed"])
        at_limit = bool(answer["limit"])
    except httpx.HTTPStatusError as exc:
        return _Outcome(0, problem=f"The website answered {exc.response.status_code}.")
    except httpx.HTTPError as exc:
        return _Outcome(0, problem=f"The website did not answer ({type(exc).__name__}).")
    except (ValueError, KeyError, TypeError):
        return _Outcome(0, problem="The website gave an unexpected answer.")

    handled = max(0, min(handled, len(emails)))
    failed = max(0, min(failed, handled))
    if handled == len(emails):
        return _Outcome(handled, failed)
    return _Outcome(
        handled,
        failed,
        _LIMIT_REACHED if at_limit else "Gmail did not accept the email.",
        at_limit,
    )


# ---------------------------------------------------------------------------
# What it says (the SMTP way; the website's function has its own copy)
# ---------------------------------------------------------------------------
def _subject(message: _Message) -> str:
    is_practice = (
        isinstance(message, EmergencyAlert) and message.source == AlertSource.PRACTICE
    )
    return f"{'Practice: ' if is_practice else ''}{message.title}"[:160]


def _pakistan_time(value: datetime) -> str:
    """"27 December 2026, 10:42 PM". Pakistan has no summer time."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    local = value.astimezone(timezone(timedelta(hours=5)))
    return f"{local.day} {local:%B %Y}, {local:%I:%M %p}".replace(", 0", ", ")


def _source_line(message: _Message) -> str:
    """Who says so, and since when. At the end of each email."""
    if isinstance(message, Announcement):
        return (
            "Sent by the CivicWatch administrators on "
            f"{_pakistan_time(message.created_at)} (Pakistan time)."
        )
    said = {
        AlertSource.USGS: "Reported by the US Geological Survey.",
        AlertSource.PMD: "Reported by the Pakistan Meteorological Department.",
        AlertSource.GDACS: "Reported by GDACS (United Nations and European Commission).",
        AlertSource.ADMIN: "Sent by the CivicWatch administrators.",
        AlertSource.PRACTICE: "This is only practice. Nothing has happened.",
    }[AlertSource(message.source)]
    return (
        f"{said} Since {_pakistan_time(message.started_at)}, valid until "
        f"{_pakistan_time(message.expires_at)} (Pakistan time)."
    )


_REASON = "You get this because you have a CivicWatch account."


_PAGE = (
    '<!DOCTYPE html><html lang="en"><body style="margin:0;padding:16px;'
    "font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;"
    'color:#1e293b;">'
)


def _compose(message: _Message) -> tuple[str, str, str]:
    if isinstance(message, Announcement):
        return _compose_announcement(message)
    return _compose_alert(message)


def _compose_announcement(news: Announcement) -> tuple[str, str, str]:
    text_body = "\n\n".join([news.message, _source_line(news), _REASON])
    html_body = (
        f'{_PAGE}<h1 style="font-size:20px;color:#0f766e;">{escape(news.title)}</h1>'
        f"<p>{escape(news.message).replace(chr(10), '<br>')}</p>"
        f'<p style="font-size:13px;color:#64748b;">{escape(_source_line(news))}<br>'
        f"{escape(_REASON)}</p></body></html>"
    )
    return _subject(news), text_body, html_body


def _compose_alert(alert: EmergencyAlert) -> tuple[str, str, str]:
    """Subject, plain text and HTML of an alert email."""
    kind = EmergencyKind(alert.kind)
    text_body = "\n\n".join(
        [alert.message, what_to_do(kind), _source_line(alert), _REASON]
    )
    steps = "".join(f"<li>{escape(line)}</li>" for line in GUIDES[kind].precautions)
    numbers = "".join(
        f'<li><strong style="font-size:20px;">{escape(entry.number)}</strong> '
        f"{escape(entry.name)}. {escape(entry.text)}</li>"
        for entry in NUMBERS
    )
    html_body = (
        f'{_PAGE}<h1 style="font-size:20px;color:#b91c1c;">{escape(_subject(alert))}</h1>'
        f"<p>{escape(alert.message)}</p>"
        f'<h2 style="font-size:16px;">What to do now</h2><ol>{steps}</ol>'
        f'<h2 style="font-size:16px;color:#b91c1c;">{escape(HELP_TITLE)}</h2>'
        f"<ul>{numbers}</ul><p>{escape(SOS_HINT)}</p>"
        f'<p style="font-size:13px;color:#64748b;">{escape(_source_line(alert))}<br>'
        f"{escape(_REASON)}</p></body></html>"
    )
    return _subject(alert), text_body, html_body
