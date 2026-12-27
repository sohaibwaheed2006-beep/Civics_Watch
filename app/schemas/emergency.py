"""Schemas for alerts, hospitals and calls for help."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from app.core.enums import (
    AlertEmailStatus,
    AlertSource,
    EmergencyKind,
    SosEventKind,
    SosNeed,
    SosStatus,
    SosUrgency,
)
from app.schemas.common import APIModel
from app.schemas.user import Phone

__all__ = [
    "AlertCreate",
    "AlertRead",
    "AlertUpdate",
    "AdminAlertRead",
    "EmergencyNow",
    "EmergencyStatus",
    "HospitalCreate",
    "HospitalNear",
    "HospitalRead",
    "HospitalUpdate",
    "PracticeCreate",
    "SosAssign",
    "SosComplete",
    "SosCreate",
    "SosMessageCreate",
    "SosRead",
    "SourceRead",
    "SwitchesUpdate",
]

Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]
AlertText = Annotated[str, Field(min_length=20, max_length=700)]
AlertHours = Annotated[int, Field(ge=1, le=168, description="How long it lasts from now.")]


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------
class AlertRead(APIModel):
    """What everybody sees."""

    id: int
    kind: EmergencyKind
    title: str
    area: str
    message: str
    source: AlertSource
    source_url: str | None = None
    magnitude: float | None = None
    latitude: float | None = None
    longitude: float | None = None
    started_at: datetime
    announced_at: datetime | None = None
    expires_at: datetime
    ended_at: datetime | None = None


class AdminAlertRead(AlertRead):
    """With what only an administrator needs."""

    written_by_ai: bool
    held_because: str | None = None
    email_status: AlertEmailStatus
    email_total: int
    email_sent: int
    email_failed: int
    email_next_at: datetime | None = None
    email_problem: str | None = None


class AlertCreate(APIModel):
    kind: EmergencyKind
    area: str = Field(min_length=2, max_length=100, examples=["Lahore and Sheikhupura"])
    message: AlertText | None = Field(
        default=None, description="Leave out for the standard message."
    )
    hours: AlertHours = 24


class AlertUpdate(APIModel):
    message: AlertText | None = None
    hours: AlertHours | None = None

    @model_validator(mode="after")
    def _require_a_change(self) -> Self:
        if self.message is None and self.hours is None:
            raise ValueError("provide a message or hours")
        return self


class PracticeCreate(APIModel):
    kind: EmergencyKind


# ---------------------------------------------------------------------------
# Hospitals
# ---------------------------------------------------------------------------
class HospitalRead(APIModel):
    id: int
    name: str
    city: str | None = None
    address: str | None = None
    phone: str | None = None
    latitude: float
    longitude: float
    is_active: bool
    staff_count: int = Field(default=0, description="Accounts that can answer calls.")


class HospitalNear(APIModel):
    id: int
    name: str
    city: str | None = None
    address: str | None = None
    phone: str | None = None
    latitude: float
    longitude: float
    distance_km: float
    answers_here: bool = Field(description="Whether it can get an SOS from the app.")


class HospitalCreate(APIModel):
    name: str = Field(min_length=3, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    address: str | None = Field(default=None, max_length=300)
    phone: Phone | None = None
    latitude: Latitude
    longitude: Longitude


class HospitalUpdate(APIModel):
    name: str | None = Field(default=None, min_length=3, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    address: str | None = Field(default=None, max_length=300)
    phone: Phone | None = None
    latitude: Latitude | None = None
    longitude: Longitude | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def _require_a_change(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("provide at least one field to update")
        return self


# ---------------------------------------------------------------------------
# Calls for help
# ---------------------------------------------------------------------------
class SosCreate(APIModel):
    need: SosNeed
    people_count: int = Field(default=1, ge=1, le=500)
    phone: Phone
    note: str | None = Field(default=None, max_length=1000)
    latitude: Latitude
    longitude: Longitude
    hospital_id: int | None = Field(
        default=None, ge=1, description="Leave out to let the system choose."
    )


class SosMessageCreate(APIModel):
    body: str = Field(min_length=1, max_length=500)


class SosAssign(APIModel):
    hospital_id: int = Field(ge=1)


class SosComplete(APIModel):
    note: str | None = Field(default=None, max_length=500)


class SosEventRead(APIModel):
    id: int
    kind: SosEventKind
    body: str
    created_at: datetime
    by: Literal["system", "citizen", "hospital", "admin"]
    name: str | None = Field(default=None, description="Who wrote it, if a person did.")


class SosRead(APIModel):
    id: int
    need: SosNeed
    people_count: int
    phone: str
    note: str | None = None
    latitude: float
    longitude: float
    urgency: SosUrgency
    summary: str | None = None
    status: SosStatus
    citizen_name: str
    worker_name: str | None = None
    hospital: HospitalNear | None = None
    created_at: datetime
    given_at: datetime | None = None
    passes_on_at: datetime | None = Field(
        default=None, description="When it goes to the next hospital if nobody answers."
    )
    escalated_at: datetime | None = None
    accepted_at: datetime | None = None
    closed_at: datetime | None = None
    events: list[SosEventRead]


# ---------------------------------------------------------------------------
# Overview
# ---------------------------------------------------------------------------
class EmergencyNow(APIModel):
    """Polled by every signed-in page, so it stays small."""

    alerts: list[AlertRead]
    my_sos: SosRead | None = None
    open_calls: int = Field(description="Unanswered calls for this hospital or admin.")
    waiting_alerts: int = Field(description="Alerts an administrator must decide about.")
    answer_minutes: int


class SourceRead(APIModel):
    source: AlertSource
    checked_at: datetime | None = None
    answered_at: datetime | None = None
    is_working: bool | None = None


class EmergencyStatus(APIModel):
    auto_alerts: bool
    is_watching: bool = Field(description="Whether this server looks at the sources.")
    emails_ready: bool
    email_accounts: int = Field(description="Accounts an emergency email goes to.")
    hospitals: int
    connected_hospitals: int
    practice_allowed: bool
    needs_own_password: bool = Field(
        description="The administrator has the example password, so changes and calls are locked."
    )
    answer_minutes: int
    sources: list[SourceRead]
    waiting: list[AdminAlertRead]


class SwitchesUpdate(APIModel):
    auto_alerts: bool
