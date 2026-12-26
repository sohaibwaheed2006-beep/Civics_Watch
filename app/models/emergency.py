"""Emergencies: hospitals, flood and earthquake alerts, and calls for help."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    AlertEmailStatus,
    AlertSource,
    EmergencyKind,
    SosEventKind,
    SosNeed,
    SosStatus,
    SosUrgency,
)
from app.db.base import Base, TimestampMixin, utcnow

if TYPE_CHECKING:
    from app.models.user import User

__all__ = [
    "EmergencyAlert",
    "EmergencySettings",
    "Hospital",
    "SosEvent",
    "SosRequest",
]


def _choice(kind: type[StrEnum]) -> Enum:
    return Enum(
        kind,
        native_enum=False,
        length=20,
        values_callable=lambda enum: [member.value for member in enum],
        validate_strings=True,
    )


class Hospital(TimestampMixin, Base):
    """A hospital people can find on the map.

    It can answer calls for help once somebody who works there has an account
    (``users.hospital_id``).
    """

    __tablename__ = "hospitals"
    __table_args__ = (
        Index("ix_hospitals_position", "latitude", "longitude"),
        {"comment": "Hospitals. The first list is from OpenStreetMap (ODbL)."},
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    source_ref: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        unique=True,
        doc="Where the entry comes from, e.g. osm:way/123. Null when an admin added it.",
    )

    staff: Mapped[list["User"]] = relationship("User", back_populates="hospital")


class EmergencyAlert(TimestampMixin, Base):
    """One flood or earthquake, and the message sent to everybody about it."""

    __tablename__ = "emergency_alerts"
    __table_args__ = ({"comment": "Flood and earthquake alerts."},)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kind: Mapped[EmergencyKind] = mapped_column(_choice(EmergencyKind), nullable=False)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    area: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    written_by_ai: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    source: Mapped[AlertSource] = mapped_column(_choice(AlertSource), nullable=False)
    source_id: Mapped[str | None] = mapped_column(
        String(200),
        nullable=True,
        unique=True,
        doc="The source's own id, so the same event is never announced twice.",
    )
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    magnitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    announced_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        doc="Null while it waits for an administrator to decide.",
    )
    held_because: Mapped[str | None] = mapped_column(
        String(300), nullable=True, doc="Why it was not announced by itself."
    )
    ended_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    email_status: Mapped[AlertEmailStatus] = mapped_column(
        _choice(AlertEmailStatus), nullable=False, default=AlertEmailStatus.OFF
    )
    email_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    email_sent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    email_failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    email_last_user_id: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        doc="Everybody up to this account has been handled. Sending resumes here.",
    )
    email_tries: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, doc="Failed tries in a row."
    )
    email_next_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        doc="Not before this time. Also keeps two servers off the same batch.",
    )
    email_problem: Mapped[str | None] = mapped_column(
        String(200), nullable=True, doc="Why sending is waiting or has stopped."
    )


class EmergencySettings(Base):
    """The one row of switches an administrator can change."""

    __tablename__ = "emergency_settings"
    __table_args__ = ({"comment": "Emergency switches (one row)."},)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    auto_alerts: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class SosRequest(TimestampMixin, Base):
    """A citizen's call for medical help and the hospital that has it."""

    __tablename__ = "sos_requests"
    __table_args__ = (
        # One open call per person, even if the button is pressed twice.
        Index(
            "uq_sos_requests_open_citizen",
            "citizen_id",
            unique=True,
            postgresql_where=text("status IN ('sent', 'accepted')"),
            sqlite_where=text("status IN ('sent', 'accepted')"),
        ),
        Index("ix_sos_requests_hospital_status", "hospital_id", "status"),
        {"comment": "Calls for medical help."},
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    citizen_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    alert_id: Mapped[int | None] = mapped_column(
        ForeignKey("emergency_alerts.id", ondelete="SET NULL"), nullable=True
    )
    hospital_id: Mapped[int | None] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True
    )
    worker_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    need: Mapped[SosNeed] = mapped_column(_choice(SosNeed), nullable=False)
    people_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    phone: Mapped[str] = mapped_column(String(32), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)

    urgency: Mapped[SosUrgency] = mapped_column(_choice(SosUrgency), nullable=False)
    summary: Mapped[str | None] = mapped_column(
        String(200), nullable=True, doc="One line for the hospital, written by the AI."
    )
    status: Mapped[SosStatus] = mapped_column(
        _choice(SosStatus), nullable=False, default=SosStatus.SENT, index=True
    )

    given_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        doc="When the present hospital got it. Starts the waiting time.",
    )
    escalated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        doc="Set when no other hospital is left to ask.",
    )
    accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    citizen: Mapped["User"] = relationship("User", foreign_keys=[citizen_id])
    worker: Mapped["User | None"] = relationship("User", foreign_keys=[worker_id])
    hospital: Mapped["Hospital | None"] = relationship("Hospital")
    events: Mapped[list["SosEvent"]] = relationship(
        "SosEvent",
        back_populates="request",
        order_by="SosEvent.id",
        cascade="all, delete-orphan",
    )


class SosEvent(Base):
    """One step or message in a call for help."""

    __tablename__ = "sos_events"
    __table_args__ = ({"comment": "History and messages of calls for help."},)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sos_id: Mapped[int] = mapped_column(
        ForeignKey("sos_requests.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[SosEventKind] = mapped_column(_choice(SosEventKind), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        doc="Null when the system did it.",
    )
    hospital_id: Mapped[int | None] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    request: Mapped["SosRequest"] = relationship("SosRequest", back_populates="events")
    actor: Mapped["User | None"] = relationship("User")
