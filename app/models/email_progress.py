"""How far an email to many accounts has got."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum

from sqlalchemy import DateTime, Enum, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import AlertEmailStatus

__all__ = ["EmailProgress", "choice"]


def choice(kind: type[StrEnum]) -> Enum:
    """A column that holds one value of ``kind``, stored as its text."""
    return Enum(
        kind,
        native_enum=False,
        length=20,
        values_callable=lambda enum: [member.value for member in enum],
        validate_strings=True,
    )


class EmailProgress:
    """Columns of whatever :mod:`app.services.messages.emergency_email` sends out.

    Kept with the message itself, so a restart or Gmail's daily limit only
    delays the rest.
    """

    email_status: Mapped[AlertEmailStatus] = mapped_column(
        choice(AlertEmailStatus), nullable=False, default=AlertEmailStatus.OFF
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
