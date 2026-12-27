"""Emergency endpoints: alerts, hospitals and calls for help.

Mounted at ``/emergency``. Everybody signed in can read alerts and hospitals
near them. A call for help is visible to the citizen who sent it, the hospital
that has it now, and administrators.

Online, an administrator who still has the public example password is kept out
of all of it (see ``require_own_password``).
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Query, status
from sqlalchemy import func, select

from app.api.deps import AdminUser, CurrentUser, DbSession, PaginationDep, SettingsDep
from app.core.config import Settings
from app.core.enums import EmergencyKind, UserRole
from app.core.exceptions import PermissionDeniedError
from app.models.emergency import EmergencyAlert, Hospital, SosRequest
from app.models.user import User
from app.schemas.common import ErrorResponse, MessageResponse, Page
from app.schemas.emergency import (
    AdminAlertRead,
    AlertCreate,
    AlertRead,
    AlertUpdate,
    EmergencyNow,
    EmergencyStatus,
    HospitalCreate,
    HospitalNear,
    HospitalRead,
    HospitalUpdate,
    PracticeCreate,
    SosAssign,
    SosComplete,
    SosCreate,
    SosEventRead,
    SosMessageCreate,
    SosRead,
    SourceRead,
    SwitchesUpdate,
)
from app.services.emergency import (
    emergency_service,
    emergency_watch,
    hospital_service,
    sos_service,
)
from app.services.messages import emergency_email
from app.services.emergency.emergency_feeds import distance_km

router = APIRouter(
    responses={
        status.HTTP_401_UNAUTHORIZED: {"model": ErrorResponse},
        status.HTTP_403_FORBIDDEN: {"model": ErrorResponse},
        status.HTTP_404_NOT_FOUND: {"model": ErrorResponse},
        status.HTTP_409_CONFLICT: {"model": ErrorResponse},
    }
)


def _checked_admin(admin: AdminUser, settings: SettingsDep) -> User:
    emergency_service.require_own_password(settings, admin)
    return admin


def _checked_user(user: CurrentUser, settings: SettingsDep) -> User:
    # The demo administrator only ever sees the calls of demo accounts.
    if UserRole(user.role) == UserRole.ADMIN and not user.is_demo:
        emergency_service.require_own_password(settings, user)
    return user


def _checked_call_admin(admin: AdminUser, settings: SettingsDep) -> User:
    return _checked_user(admin, settings)


EmergencyAdmin = Annotated[User, Depends(_checked_admin)]
#: Anybody signed in, for the endpoints that show or change calls for help.
CallUser = Annotated[User, Depends(_checked_user)]
CallAdmin = Annotated[User, Depends(_checked_call_admin)]
AlertId = Annotated[int, Path(ge=1)]
CallId = Annotated[int, Path(ge=1)]


# ---------------------------------------------------------------------------
# Building answers
# ---------------------------------------------------------------------------
def _read_call(call: SosRequest, settings: Settings) -> SosRead:
    def by(actor: User | None) -> str:
        if actor is None:
            return "system"
        if actor.id == call.citizen_id:
            return "citizen"
        return "admin" if UserRole(actor.role) == UserRole.ADMIN else "hospital"

    passes_on_at: datetime | None = None
    if call.status == "sent" and call.given_at and call.escalated_at is None:
        passes_on_at = call.given_at + timedelta(minutes=settings.SOS_ANSWER_MINUTES)
    return SosRead(
        **{
            name: getattr(call, name)
            for name in (
                "id",
                "need",
                "people_count",
                "phone",
                "note",
                "latitude",
                "longitude",
                "urgency",
                "summary",
                "status",
                "created_at",
                "given_at",
                "escalated_at",
                "accepted_at",
                "closed_at",
            )
        },
        citizen_name=call.citizen.full_name,
        worker_name=call.worker.full_name if call.worker else None,
        hospital=_read_near(
            call.hospital,
            distance_km(
                call.latitude,
                call.longitude,
                call.hospital.latitude,
                call.hospital.longitude,
            ),
            True,
        )
        if call.hospital
        else None,
        passes_on_at=passes_on_at,
        events=[
            SosEventRead(
                id=event.id,
                kind=event.kind,
                body=event.body,
                created_at=event.created_at,
                by=by(event.actor),
                name=event.actor.full_name if event.actor else None,
            )
            for event in call.events
        ],
    )


def _read_near(hospital: Hospital, away: float, answers: bool) -> HospitalNear:
    """A hospital together with how far away it is and whether it answers here."""
    return HospitalNear(
        id=hospital.id,
        name=hospital.name,
        city=hospital.city,
        address=hospital.address,
        phone=hospital.phone,
        latitude=hospital.latitude,
        longitude=hospital.longitude,
        distance_km=round(away, 1),
        answers_here=answers,
    )


# ---------------------------------------------------------------------------
# Overview
# ---------------------------------------------------------------------------
@router.get("/now", response_model=EmergencyNow, summary="What is going on right now")
def now(db: DbSession, user: CurrentUser, settings: SettingsDep) -> EmergencyNow:
    mine = sos_service.my_open_call(db, user)
    is_admin = UserRole(user.role) == UserRole.ADMIN
    return EmergencyNow(
        alerts=[AlertRead.model_validate(a) for a in emergency_service.active_alerts(db)],
        my_sos=_read_call(mine, settings) if mine else None,
        open_calls=sos_service.count_open(db, user),
        waiting_alerts=len(emergency_service.waiting_alerts(db)) if is_admin else 0,
        answer_minutes=settings.SOS_ANSWER_MINUTES,
    )


@router.get(
    "/status", response_model=EmergencyStatus, summary="How the system is set up (admin)"
)
def get_status(db: DbSession, admin: AdminUser, settings: SettingsDep) -> EmergencyStatus:
    auto_alerts = emergency_service.switches(db).auto_alerts
    db.commit()
    return EmergencyStatus(
        auto_alerts=auto_alerts,
        is_watching=settings.watches_emergencies,
        emails_ready=settings.emails_enabled,
        email_accounts=emergency_email.count_recipients(db, settings),
        hospitals=db.scalar(
            select(func.count(Hospital.id)).where(Hospital.is_active.is_(True))
        )
        or 0,
        # Online, the demo hospital helps nobody.
        connected_hospitals=len(
            sos_service.connected_ids(db, demo=settings.practice_alerts_allowed)
        ),
        practice_allowed=settings.practice_alerts_allowed,
        needs_own_password=emergency_service.is_locked(settings, admin),
        answer_minutes=settings.SOS_ANSWER_MINUTES,
        sources=[
            SourceRead.model_validate(source) for source in emergency_watch.source_health()
        ],
        waiting=[
            AdminAlertRead.model_validate(a) for a in emergency_service.waiting_alerts(db)
        ],
    )


@router.patch(
    "/status",
    response_model=EmergencyStatus,
    summary="Switch automatic alerts on or off (admin)",
)
def update_switches(
    db: DbSession, admin: EmergencyAdmin, settings: SettingsDep, payload: SwitchesUpdate
) -> EmergencyStatus:
    emergency_service.switches(db).auto_alerts = payload.auto_alerts
    db.commit()
    return get_status(db, admin, settings)


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------
@router.get("/alerts", response_model=Page[AlertRead], summary="Alerts so far")
def list_alerts(
    db: DbSession, user: CurrentUser, pagination: PaginationDep
) -> Page[AlertRead]:
    items, total = emergency_service.list_alerts(
        db, offset=pagination.offset, limit=pagination.limit
    )
    return Page[AlertRead].create(
        items=[AlertRead.model_validate(alert) for alert in items],
        page=pagination.page,
        page_size=pagination.page_size,
        total_items=total,
    )


@router.get(
    "/admin/alerts",
    response_model=Page[AdminAlertRead],
    summary="Alerts so far, with their emails (admin)",
)
def list_alerts_for_admin(
    db: DbSession, admin: AdminUser, pagination: PaginationDep
) -> Page[AdminAlertRead]:
    items, total = emergency_service.list_alerts(
        db, offset=pagination.offset, limit=pagination.limit
    )
    return Page[AdminAlertRead].create(
        items=[AdminAlertRead.model_validate(alert) for alert in items],
        page=pagination.page,
        page_size=pagination.page_size,
        total_items=total,
    )


@router.post(
    "/alerts",
    response_model=AdminAlertRead,
    status_code=status.HTTP_201_CREATED,
    summary="Warn everybody by hand (admin)",
)
def start_alert(
    db: DbSession, admin: EmergencyAdmin, settings: SettingsDep, payload: AlertCreate
) -> AdminAlertRead:
    alert = emergency_service.start_alert(
        db,
        settings,
        actor=admin,
        kind=payload.kind,
        area=payload.area,
        message=payload.message,
        hours=payload.hours,
    )
    return AdminAlertRead.model_validate(alert)


@router.patch(
    "/alerts/{alert_id}", response_model=AdminAlertRead, summary="Correct an alert (admin)"
)
def edit_alert(
    db: DbSession, admin: EmergencyAdmin, alert_id: AlertId, payload: AlertUpdate
) -> AdminAlertRead:
    alert = emergency_service.get_alert(db, alert_id)
    emergency_service.edit_alert(db, alert, message=payload.message, hours=payload.hours)
    return AdminAlertRead.model_validate(alert)


@router.post(
    "/alerts/{alert_id}/send",
    response_model=AdminAlertRead,
    summary="Send an alert that was held back (admin)",
)
def send_alert(
    db: DbSession, admin: EmergencyAdmin, settings: SettingsDep, alert_id: AlertId
) -> AdminAlertRead:
    alert: EmergencyAlert = emergency_service.get_alert(db, alert_id)
    emergency_service.announce(db, settings, alert)
    return AdminAlertRead.model_validate(alert)


@router.post(
    "/alerts/{alert_id}/end", response_model=AdminAlertRead, summary="End an alert (admin)"
)
def end_alert(db: DbSession, admin: EmergencyAdmin, alert_id: AlertId) -> AdminAlertRead:
    alert = emergency_service.end_alert(db, emergency_service.get_alert(db, alert_id))
    return AdminAlertRead.model_validate(alert)


@router.post(
    "/alerts/{alert_id}/resume-emails",
    response_model=AdminAlertRead,
    summary="Send the remaining emails now (admin)",
)
def resume_emails(
    db: DbSession, admin: EmergencyAdmin, settings: SettingsDep, alert_id: AlertId
) -> AdminAlertRead:
    alert = emergency_service.get_alert(db, alert_id)
    emergency_service.resume_emails(db, settings, alert)
    return AdminAlertRead.model_validate(alert)


@router.post(
    "/practice",
    response_model=AdminAlertRead,
    status_code=status.HTTP_201_CREATED,
    summary="Try it with a made-up event (admin, only on a test database)",
)
def practice(
    db: DbSession, admin: EmergencyAdmin, settings: SettingsDep, payload: PracticeCreate
) -> AdminAlertRead:
    if not settings.practice_alerts_allowed:
        raise PermissionDeniedError("Practice alerts only work on a test database.")
    event = emergency_service.practice_event(EmergencyKind(payload.kind))
    return AdminAlertRead.model_validate(
        emergency_service.handle_event(db, settings, event)
    )


# ---------------------------------------------------------------------------
# Hospitals
# ---------------------------------------------------------------------------
@router.get(
    "/hospitals/nearby",
    response_model=list[HospitalNear],
    summary="Hospitals around a place, nearest first",
)
def nearby_hospitals(
    db: DbSession,
    user: CurrentUser,
    latitude: Annotated[float, Query(ge=-90, le=90)],
    longitude: Annotated[float, Query(ge=-180, le=180)],
    limit: Annotated[int, Query(ge=1, le=50)] = 12,
) -> list[HospitalNear]:
    return [
        _read_near(hospital, away, answers)
        for hospital, away, answers in sos_service.nearby_hospitals(
            db, latitude=latitude, longitude=longitude, limit=limit, demo=user.is_demo
        )
    ]


@router.get("/hospitals", response_model=Page[HospitalRead], summary="All hospitals (admin)")
def list_hospitals(
    db: DbSession,
    admin: AdminUser,
    pagination: PaginationDep,
    search: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    connected: Annotated[
        bool | None, Query(description="Only hospitals with (or without) staff accounts.")
    ] = None,
) -> Page[HospitalRead]:
    rows, total = hospital_service.list_hospitals(
        db,
        search=search,
        connected=connected,
        offset=pagination.offset,
        limit=pagination.limit,
    )
    return Page[HospitalRead].create(
        items=[_read_hospital(hospital, count) for hospital, count in rows],
        page=pagination.page,
        page_size=pagination.page_size,
        total_items=total,
    )


def _read_hospital(hospital: Hospital, staff_count: int) -> HospitalRead:
    return HospitalRead.model_validate(
        {
            name: getattr(hospital, name)
            for name in HospitalRead.model_fields
            if name != "staff_count"
        }
        | {"staff_count": staff_count}
    )


@router.post(
    "/hospitals",
    response_model=HospitalRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add a hospital (admin)",
)
def add_hospital(
    db: DbSession, admin: EmergencyAdmin, payload: HospitalCreate
) -> HospitalRead:
    return _read_hospital(hospital_service.add_hospital(db, payload), 0)


@router.patch(
    "/hospitals/{hospital_id}", response_model=HospitalRead, summary="Edit a hospital (admin)"
)
def edit_hospital(
    db: DbSession,
    admin: EmergencyAdmin,
    hospital_id: Annotated[int, Path(ge=1)],
    payload: HospitalUpdate,
) -> HospitalRead:
    return _read_hospital(*hospital_service.edit_hospital(db, hospital_id, payload))


# ---------------------------------------------------------------------------
# Calls for help
# ---------------------------------------------------------------------------
@router.post(
    "/sos",
    response_model=SosRead,
    status_code=status.HTTP_201_CREATED,
    summary="Call for medical help (citizen)",
)
def send_sos(
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDep,
    background: BackgroundTasks,
    payload: SosCreate,
) -> SosRead:
    call = sos_service.create_call(db, citizen=user, **payload.model_dump())
    background.add_task(sos_service.judge_later, call.id, settings)
    return _read_call(call, settings)


@router.get("/sos", response_model=Page[SosRead], summary="Calls I can see")
def list_sos(
    db: DbSession,
    user: CallUser,
    settings: SettingsDep,
    pagination: PaginationDep,
    is_open: Annotated[bool, Query(description="Open calls, or closed ones.")] = True,
) -> Page[SosRead]:
    items, total = sos_service.list_calls(
        db, user, is_open=is_open, offset=pagination.offset, limit=pagination.limit
    )
    return Page[SosRead].create(
        items=[_read_call(call, settings) for call in items],
        page=pagination.page,
        page_size=pagination.page_size,
        total_items=total,
    )


@router.get("/sos/{call_id}", response_model=SosRead, summary="One call")
def get_sos(
    db: DbSession, user: CallUser, settings: SettingsDep, call_id: CallId
) -> SosRead:
    return _read_call(sos_service.get_call(db, user, call_id), settings)


@router.post("/sos/{call_id}/accept", response_model=SosRead, summary="Answer it (hospital)")
def accept_sos(
    db: DbSession, user: CallUser, settings: SettingsDep, call_id: CallId
) -> SosRead:
    return _read_call(sos_service.accept(db, user, call_id), settings)


@router.post("/sos/{call_id}/messages", response_model=SosRead, summary="Write a message")
def message_sos(
    db: DbSession,
    user: CallUser,
    settings: SettingsDep,
    call_id: CallId,
    payload: SosMessageCreate,
) -> SosRead:
    return _read_call(sos_service.add_message(db, user, call_id, payload.body), settings)


@router.post(
    "/sos/{call_id}/pass-on",
    response_model=MessageResponse,
    summary="Give it to the next hospital (hospital or admin)",
)
def pass_on_sos(db: DbSession, user: CallUser, call_id: CallId) -> MessageResponse:
    # Only a sentence: from now on the call belongs to another hospital.
    before = sos_service.get_call(db, user, call_id).hospital_id
    call = sos_service.pass_on(db, user, call_id)
    if call.hospital is not None and call.hospital_id != before:
        return MessageResponse(message=f"{call.hospital.name} has the call now.")
    return MessageResponse(
        message="No other hospital nearby answers here. Please phone the caller or 1122."
    )


@router.post(
    "/sos/{call_id}/assign", response_model=SosRead, summary="Choose the hospital (admin)"
)
def assign_sos(
    db: DbSession,
    admin: CallAdmin,
    settings: SettingsDep,
    call_id: CallId,
    payload: SosAssign,
) -> SosRead:
    return _read_call(
        sos_service.give_to(db, admin, call_id, payload.hospital_id), settings
    )


@router.post(
    "/sos/{call_id}/complete",
    response_model=SosRead,
    summary="Help was given (hospital or admin)",
)
def complete_sos(
    db: DbSession,
    user: CallUser,
    settings: SettingsDep,
    call_id: CallId,
    payload: SosComplete,
) -> SosRead:
    return _read_call(sos_service.complete(db, user, call_id, payload.note), settings)


@router.post(
    "/sos/{call_id}/cancel", response_model=SosRead, summary="I no longer need help (citizen)"
)
def cancel_sos(
    db: DbSession, user: CurrentUser, settings: SettingsDep, call_id: CallId
) -> SosRead:
    return _read_call(sos_service.cancel(db, user, call_id), settings)
