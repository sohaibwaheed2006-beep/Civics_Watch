"""Calls for medical help: from a citizen to the nearest hospital that answers.

A call goes to one hospital at a time. If nobody there answers in
``SOS_ANSWER_MINUTES`` it moves to the next nearest, and when no hospital is
left the administrators are told and the citizen is told to phone 1122. All of
that happens without a person deciding.

Only a hospital with a staff account ("connected") can get a call. The others
are on the map with their phone numbers.

Demo accounts are open to everybody, so the two worlds never meet: a real
person's call only goes to real staff, and a tester's call only to demo staff.
The same holds for who can see a call, administrators included.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Sequence

from sqlalchemy import and_, case, func, not_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import (
    NotificationType,
    SosEventKind,
    SosNeed,
    SosStatus,
    SosUrgency,
    UserRole,
)
from app.core.exceptions import (
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
    UnprocessableEntityError,
)
from app.core.logging import get_logger
from app.db.base import utcnow
from app.models.emergency import Hospital, SosEvent, SosRequest
from app.models.user import DEMO_DOMAIN, User
from app.services.emergency import emergency_ai, emergency_service
from app.services.messages import notification_service
from app.services.emergency.emergency_feeds import distance_km

logger = get_logger(__name__)

__all__ = [
    "accept",
    "add_message",
    "cancel",
    "complete",
    "connected_ids",
    "count_open",
    "create_call",
    "get_call",
    "give_to",
    "judge_later",
    "list_calls",
    "my_open_call",
    "nearby_hospitals",
    "pass_on",
    "pass_on_unanswered",
]

OPEN = (SosStatus.SENT, SosStatus.ACCEPTED)

#: Further away than this a hospital is no help.
_REACH_KM = 150
#: A call already waiting at a hospital counts like this many extra km.
_KM_PER_OPEN_CALL = 5
_CALLS_PER_HOUR = 5
#: Start of ``Hospital.source_ref`` for hospitals that do not exist.
DEMO_REF = "demo:"


# ---------------------------------------------------------------------------
# Hospitals
# ---------------------------------------------------------------------------
def _is_staff():
    return and_(
        User.hospital_id.is_not(None),
        User.role == UserRole.WORKER,
        User.is_active.is_(True),
    )


#: Not the hospital that exists only for trying the app out.
_IS_REAL = or_(
    Hospital.source_ref.is_(None), not_(Hospital.source_ref.startswith(DEMO_REF))
)


def _is_demo_staff():
    return User.email.endswith(DEMO_DOMAIN)


def connected_ids(db: Session, *, demo: bool) -> set[int]:
    """Hospitals that have somebody to answer a real person, or a tester."""
    return set(
        db.scalars(
            select(Hospital.id)
            .join(User, User.hospital_id == Hospital.id)
            .where(
                Hospital.is_active.is_(True),
                _is_staff(),
                _is_demo_staff() if demo else and_(not_(_is_demo_staff()), _IS_REAL),
            )
            .distinct()
        )
    )


def nearby_hospitals(
    db: Session, *, latitude: float, longitude: float, limit: int, demo: bool
) -> list[tuple[Hospital, float, bool]]:
    """Nearest hospitals first, as (hospital, km, answers here)."""
    connected = connected_ids(db, demo=demo)
    found: list[tuple[Hospital, float, bool]] = []
    for reach in (15, 60, _REACH_KM):
        north = reach / 111
        east = north / max(math.cos(math.radians(latitude)), 0.1)
        box = and_(
            Hospital.latitude.between(latitude - north, latitude + north),
            Hospital.longitude.between(longitude - east, longitude + east),
        )
        found = [
            (
                hospital,
                distance_km(latitude, longitude, hospital.latitude, hospital.longitude),
                hospital.id in connected,
            )
            for hospital in db.scalars(
                # Somebody in need must not be sent to a place that does not exist.
                select(Hospital).where(
                    Hospital.is_active.is_(True), box, *([] if demo else [_IS_REAL])
                )
            )
        ]
        if len(found) >= limit:
            break
    found.sort(key=lambda row: row[1])
    # One that answers here is always worth showing, even if others are closer.
    nearest = found[:limit]
    if connected and not any(row[2] for row in nearest):
        answering = _by_distance(db, latitude, longitude, connected)
        if answering:
            hospital, away = answering[0]
            nearest = [*nearest[: limit - 1], (hospital, away, True)]
    return nearest


def _by_distance(
    db: Session, latitude: float, longitude: float, ids: set[int]
) -> list[tuple[Hospital, float]]:
    """These hospitals, the nearest first, without those that are too far away."""
    hospitals = db.scalars(select(Hospital).where(Hospital.id.in_(ids))).all()
    rows = [
        (hospital, distance_km(latitude, longitude, hospital.latitude, hospital.longitude))
        for hospital in hospitals
    ]
    near = [
        # Testers sit anywhere in the country.
        row
        for row in rows
        if row[1] <= _REACH_KM or (row[0].source_ref or "").startswith(DEMO_REF)
    ]
    return sorted(near, key=lambda row: row[1])


def _open_calls_by(db: Session, column) -> dict[int, int]:
    rows = db.execute(
        select(column, func.count(SosRequest.id))
        .where(SosRequest.status.in_(OPEN), column.is_not(None))
        .group_by(column)
    )
    return {key: count for key, count in rows}


def _best_hospital(db: Session, call: SosRequest, skip: set[int]) -> Hospital | None:
    """The nearest one that answers, unless it already has much to do."""
    load = _open_calls_by(db, SosRequest.hospital_id)
    choices = _by_distance(
        db,
        call.latitude,
        call.longitude,
        connected_ids(db, demo=call.citizen.is_demo) - skip,
    )
    if not choices:
        return None
    return min(
        choices, key=lambda row: row[1] + _KM_PER_OPEN_CALL * load.get(row[0].id, 0)
    )[0]


def _staff_of(db: Session, call: SosRequest, hospital_id: int) -> Sequence[User]:
    """Who gets the call at this hospital. Demo calls reach only demo staff."""
    is_demo = _is_demo_staff()
    return db.scalars(
        select(User)
        .where(
            _is_staff(),
            User.hospital_id == hospital_id,
            is_demo if call.citizen.is_demo else not_(is_demo),
        )
        .order_by(User.id)
    ).all()


# ---------------------------------------------------------------------------
# Reading
# ---------------------------------------------------------------------------
def _may_see(user: User, call: SosRequest) -> bool:
    """The caller, the hospital that has the call, and administrators."""
    if call.citizen_id == user.id:
        return True
    if call.citizen.is_demo != user.is_demo:
        return False
    role = UserRole(user.role)
    return role == UserRole.ADMIN or (
        role == UserRole.WORKER
        and user.hospital_id is not None
        and call.hospital_id == user.hospital_id
    )


def get_call(db: Session, user: User, call_id: int, *, change: bool = False) -> SosRequest:
    """One call the user may see. ``change`` locks it until the commit, so two
    people cannot answer it at once."""
    stmt = select(SosRequest).where(SosRequest.id == call_id)
    if change:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    call = db.scalars(stmt).first()
    if call is None or not _may_see(user, call):
        raise NotFoundError("This call was not found, or another hospital has it now.")
    return call


def my_open_call(db: Session, user: User) -> SosRequest | None:
    return db.scalars(
        select(SosRequest).where(
            SosRequest.citizen_id == user.id, SosRequest.status.in_(OPEN)
        )
    ).first()


def _visible_to(user: User):
    role = UserRole(user.role)
    if role == UserRole.CITIZEN:
        return SosRequest.citizen_id == user.id
    from_demo = SosRequest.citizen.has(User.email.endswith(DEMO_DOMAIN))
    same_world = from_demo if user.is_demo else not_(from_demo)
    if role == UserRole.ADMIN:
        return same_world
    return and_(SosRequest.hospital_id == (user.hospital_id or 0), same_world)


def count_open(db: Session, user: User) -> int:
    """Calls that wait for this user: unanswered ones, for hospital and admin."""
    if UserRole(user.role) == UserRole.CITIZEN:
        return 0
    stmt = select(func.count(SosRequest.id)).where(
        SosRequest.status == SosStatus.SENT, _visible_to(user)
    )
    return db.scalar(stmt) or 0


_WORST_FIRST = (
    case((SosRequest.status == SosStatus.SENT, 0), else_=1),
    case(
        {SosUrgency.CRITICAL.value: 0, SosUrgency.HIGH.value: 1},
        value=SosRequest.urgency,
        else_=2,
    ),
    SosRequest.id,
)


def list_calls(
    db: Session, user: User, *, is_open: bool, offset: int, limit: int
) -> tuple[Sequence[SosRequest], int]:
    """Open calls (unanswered and urgent first) or closed ones (newest first)."""
    where = [
        SosRequest.status.in_(OPEN) if is_open else SosRequest.status.not_in(OPEN),
        _visible_to(user),
    ]
    total = db.scalar(select(func.count(SosRequest.id)).where(*where)) or 0
    order = _WORST_FIRST if is_open else (SosRequest.id.desc(),)
    items = db.scalars(
        select(SosRequest).where(*where).order_by(*order).offset(offset).limit(limit)
    ).all()
    return items, total


# ---------------------------------------------------------------------------
# History and notices
# ---------------------------------------------------------------------------
def _write(
    db: Session,
    call: SosRequest,
    kind: SosEventKind,
    body: str,
    *,
    actor: User | None = None,
) -> None:
    """Adds one line to the history of a call."""
    db.add(
        SosEvent(
            sos_id=call.id,
            kind=kind,
            actor_id=actor.id if actor else None,
            hospital_id=call.hospital_id,
            body=body,
        )
    )
    # So the next answer shows it, whatever was loaded before.
    db.flush()
    db.expire(call, ["events"])


def _notify(db: Session, user_id: int, title: str, message: str) -> None:
    notification_service.create_notification(
        db,
        user_id=user_id,
        notification_type=NotificationType.SOS,
        title=title,
        message=message,
        flush=False,
    )


_NEED_WORDS = {
    SosNeed.INJURED: "injured",
    SosNeed.ILL: "ill",
    SosNeed.TRAPPED: "trapped",
    SosNeed.OTHER: "in need of help",
}


def _in_short(call: SosRequest) -> str:
    people = "1 person" if call.people_count == 1 else f"{call.people_count} people"
    return f"{people} {_NEED_WORDS[SosNeed(call.need)]}"


# ---------------------------------------------------------------------------
# Giving a call to a hospital
# ---------------------------------------------------------------------------
def _give(
    db: Session, call: SosRequest, hospital: Hospital, *, actor: User | None = None
) -> None:
    """Hand the call to ``hospital``: its staff is told and the clock starts."""
    load = _open_calls_by(db, SosRequest.worker_id)
    staff = _staff_of(db, call, hospital.id)
    first = min(staff, key=lambda person: (load.get(person.id, 0), person.id))

    call.hospital_id = hospital.id
    call.hospital = hospital
    call.worker_id = first.id
    call.worker = first
    call.status = SosStatus.SENT
    call.given_at = utcnow()
    call.accepted_at = None
    call.escalated_at = None
    away = distance_km(call.latitude, call.longitude, hospital.latitude, hospital.longitude)
    _write(
        db,
        call,
        SosEventKind.GIVEN,
        f"Sent to {hospital.name}, {away:.{1 if away < 10 else 0}f} km away.",
        actor=actor,
    )
    for person in staff:
        _notify(
            db,
            person.id,
            f"SOS: {_in_short(call)}",
            (
                "This call is for you. Please answer it now."
                if person.id == first.id
                else f"It is with {first.full_name}. Answer it if they are busy."
            ),
        )


def _no_hospital_left(db: Session, call: SosRequest) -> None:
    """Every hospital nearby was asked: tell the caller to phone, and the admins."""
    call.escalated_at = utcnow()
    _write(
        db,
        call,
        SosEventKind.UNANSWERED,
        "No other hospital near you answers in CivicWatch. Phone 1122 now.",
    )
    _notify(
        db,
        call.citizen_id,
        "Phone 1122 now",
        "No hospital has answered your SOS yet. Do not wait for it: phone 1122.",
    )
    notification_service.notify_admins(
        db,
        notification_type=NotificationType.SOS,
        title=f"Nobody answers an SOS: {_in_short(call)}",
        message="Every connected hospital nearby was asked. Phone the caller or a hospital.",
        demo=call.citizen.is_demo,
    )


def _asked_before(call: SosRequest) -> set[int]:
    return {
        event.hospital_id
        for event in call.events
        if event.kind == SosEventKind.GIVEN and event.hospital_id is not None
    }


def _to_next(db: Session, call: SosRequest) -> bool:
    """Give the call to the next hospital. ``False`` if none is left."""
    hospital = _best_hospital(db, call, skip=_asked_before(call))
    if hospital is None:
        if call.escalated_at is None:
            _no_hospital_left(db, call)
        return False
    _give(db, call, hospital)
    return True


# ---------------------------------------------------------------------------
# What people do
# ---------------------------------------------------------------------------
def create_call(
    db: Session,
    *,
    citizen: User,
    need: SosNeed,
    people_count: int,
    phone: str,
    note: str | None,
    latitude: float,
    longitude: float,
    hospital_id: int | None,
) -> SosRequest:
    """Record a call and give it to a hospital. Commits."""
    if UserRole(citizen.role) != UserRole.CITIZEN:
        raise PermissionDeniedError("Only citizens can send an SOS here. Phone 1122.")
    if my_open_call(db, citizen) is not None:
        raise ConflictError("You already have an open SOS.")
    recent = db.scalar(
        select(func.count(SosRequest.id)).where(
            SosRequest.citizen_id == citizen.id,
            SosRequest.created_at > utcnow() - timedelta(hours=1),
        )
    )
    if (recent or 0) >= _CALLS_PER_HOUR:
        raise ConflictError(
            "You have sent several calls in the last hour. Please phone 1122."
        )

    chosen = None
    if hospital_id is not None:
        chosen = db.get(Hospital, hospital_id)
        if chosen is None or hospital_id not in connected_ids(db, demo=citizen.is_demo):
            raise UnprocessableEntityError(
                "This hospital does not answer in CivicWatch. Phone it, or let the "
                "system choose one."
            )

    alerts = emergency_service.active_alerts(db)
    call = SosRequest(
        citizen_id=citizen.id,
        alert_id=alerts[0].id if alerts else None,
        need=need,
        people_count=people_count,
        phone=phone,
        note=note,
        latitude=latitude,
        longitude=longitude,
        urgency=emergency_ai.rate_call(need, people_count, note),
        status=SosStatus.SENT,
    )
    db.add(call)
    try:
        db.flush()
    except IntegrityError:
        # The button was pressed twice; the first press counts.
        db.rollback()
        raise ConflictError("You already have an open SOS.") from None

    _write(db, call, SosEventKind.SENT, f"SOS sent: {_in_short(call)}.", actor=citizen)
    if chosen is not None:
        _give(db, call, chosen)
    else:
        _to_next(db, call)
    db.commit()
    logger.info("SOS id=%s sent to hospital id=%s", call.id, call.hospital_id)
    return call


def judge_later(call_id: int, settings: Settings) -> None:
    """Let the AI read the call after the citizen has their answer."""
    from app.db.session import get_session_factory

    with get_session_factory()() as db:
        call = db.get(SosRequest, call_id)
        if call is None or not call.note:
            return
        verdict = emergency_ai.judge_call(
            settings,
            need=SosNeed(call.need),
            people=call.people_count,
            note=call.note,
        )
        if verdict is None:
            return
        urgency, summary = verdict
        call.urgency = emergency_ai.more_urgent(SosUrgency(call.urgency), urgency)
        call.summary = summary
        db.commit()


def _must_be_open(call: SosRequest) -> None:
    if SosStatus(call.status) not in OPEN:
        raise ConflictError("This SOS is already closed.")


def _must_help(user: User, call: SosRequest) -> None:
    """Only the hospital that has the call, or an administrator."""
    if UserRole(user.role) == UserRole.CITIZEN:
        raise PermissionDeniedError("Only the hospital can do this.")


def accept(db: Session, user: User, call_id: int) -> SosRequest:
    """A hospital says it is taking care of the call. Commits."""
    call = get_call(db, user, call_id, change=True)
    if UserRole(user.role) != UserRole.WORKER:
        raise PermissionDeniedError("Only the hospital can answer an SOS.")
    _must_be_open(call)
    if call.status == SosStatus.ACCEPTED:
        raise ConflictError(
            f"{call.worker.full_name if call.worker else 'A colleague'} already answered."
        )
    call.status = SosStatus.ACCEPTED
    call.accepted_at = utcnow()
    call.escalated_at = None
    call.worker_id = user.id
    call.worker = user
    hospital = call.hospital.name if call.hospital else "The hospital"
    _write(
        db,
        call,
        SosEventKind.ACCEPTED,
        f"{user.full_name} from {hospital} answered and is helping.",
        actor=user,
    )
    _notify(
        db,
        call.citizen_id,
        f"{hospital} is helping you",
        f"{user.full_name} answered your SOS. Keep your phone free and stay where you are safe.",
    )
    db.commit()
    return call


def add_message(db: Session, user: User, call_id: int, body: str) -> SosRequest:
    """A message between the citizen and the hospital. Commits."""
    call = get_call(db, user, call_id, change=True)
    _must_be_open(call)
    _write(db, call, SosEventKind.MESSAGE, body, actor=user)

    receivers: set[int] = set()
    if user.id != call.citizen_id:
        receivers.add(call.citizen_id)
    if user.hospital_id is None and call.hospital_id is not None:
        if call.status == SosStatus.ACCEPTED and call.worker_id:
            receivers.add(call.worker_id)
        else:
            receivers.update(person.id for person in _staff_of(db, call, call.hospital_id))
    short = body if len(body) <= 140 else f"{body[:137]}..."
    for receiver in receivers:
        _notify(db, receiver, f"SOS: message from {user.full_name}", short)
    db.commit()
    return call


def pass_on(db: Session, user: User, call_id: int) -> SosRequest:
    """The hospital cannot help; ask the next one now. Commits."""
    call = get_call(db, user, call_id, change=True)
    _must_help(user, call)
    _must_be_open(call)
    name = call.hospital.name if call.hospital else None
    if name:
        _write(
            db,
            call,
            SosEventKind.UNANSWERED,
            f"{name} cannot take this call.",
            actor=user,
        )
    if not _to_next(db, call) and call.status == SosStatus.ACCEPTED:
        # Nobody else: it stays here, but it is waiting for help again.
        call.status = SosStatus.SENT
        call.accepted_at = None
    db.commit()
    return call


def give_to(db: Session, user: User, call_id: int, hospital_id: int) -> SosRequest:
    """An administrator moves a call to another hospital. Commits."""
    call = get_call(db, user, call_id, change=True)
    _must_be_open(call)
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise NotFoundError("Hospital not found.")
    if hospital_id not in connected_ids(db, demo=call.citizen.is_demo):
        if hospital_id in connected_ids(db, demo=not call.citizen.is_demo):
            raise UnprocessableEntityError(
                "Only a demo hospital can take a demo call."
                if call.citizen.is_demo
                else "This is a real call. A demo hospital cannot take it."
            )
        raise UnprocessableEntityError(
            "Nobody at this hospital has an account, so it cannot answer. Phone it."
        )
    if hospital_id == call.hospital_id and call.status == SosStatus.ACCEPTED:
        raise ConflictError("This hospital is already helping.")
    _give(db, call, hospital, actor=user)
    db.commit()
    return call


def complete(db: Session, user: User, call_id: int, note: str | None) -> SosRequest:
    """The person got help. Commits."""
    call = get_call(db, user, call_id, change=True)
    _must_help(user, call)
    _must_be_open(call)
    call.status = SosStatus.COMPLETED
    call.closed_at = utcnow()
    _write(db, call, SosEventKind.COMPLETED, note or "Help was given.", actor=user)
    _notify(db, call.citizen_id, "Your SOS is closed", note or "Help was given.")
    db.commit()
    return call


def cancel(db: Session, user: User, call_id: int) -> SosRequest:
    """The citizen no longer needs help. Commits."""
    call = get_call(db, user, call_id, change=True)
    if call.citizen_id != user.id:
        raise PermissionDeniedError("Only the person who sent the SOS can cancel it.")
    _must_be_open(call)
    call.status = SosStatus.CANCELLED
    call.closed_at = utcnow()
    _write(db, call, SosEventKind.CANCELLED, "No longer needs help.", actor=user)
    if call.hospital_id is not None:
        receivers = (
            [call.worker_id]
            if call.accepted_at is not None and call.worker_id
            else [person.id for person in _staff_of(db, call, call.hospital_id)]
        )
        for receiver in receivers:
            _notify(
                db,
                receiver,
                "SOS cancelled",
                f"{user.full_name} no longer needs help.",
            )
    db.commit()
    return call


# ---------------------------------------------------------------------------
# What the system does by itself
# ---------------------------------------------------------------------------
def pass_on_unanswered(db: Session, settings: Settings, now: datetime | None = None) -> int:
    """Move every call that waited too long to the next hospital. Commits.

    Returns how many moved.
    """
    now = now or utcnow()
    too_old = now - timedelta(minutes=settings.SOS_ANSWER_MINUTES)
    due = and_(
        SosRequest.status == SosStatus.SENT,
        or_(
            and_(SosRequest.escalated_at.is_(None), SosRequest.given_at <= too_old),
            # Nobody could take it when it came. Somebody may have joined since.
            SosRequest.hospital_id.is_(None),
        ),
    )
    moved = 0
    for call_id in db.scalars(select(SosRequest.id).where(due)).all():
        call = db.scalars(
            select(SosRequest)
            .where(SosRequest.id == call_id, due)
            .with_for_update(skip_locked=True)
            .execution_options(populate_existing=True)
        ).first()
        if call is None:  # answered a moment ago
            db.rollback()
            continue
        if call.hospital is not None:
            _write(
                db,
                call,
                SosEventKind.UNANSWERED,
                f"{call.hospital.name} did not answer in "
                f"{settings.SOS_ANSWER_MINUTES} minutes.",
            )
        moved += _to_next(db, call)
        db.commit()
    return moved
