"""Schemas for news an administrator sends."""

from __future__ import annotations

from datetime import datetime

from pydantic import Field

from app.core.enums import AlertEmailStatus, Audience
from app.schemas.common import APIModel

__all__ = [
    "AnnouncementCreate",
    "AnnouncementRead",
    "AnnouncementSetup",
    "AudienceRead",
]


class AnnouncementCreate(APIModel):
    title: str = Field(min_length=3, max_length=100, examples=["Clean-up day on Sunday"])
    message: str = Field(min_length=10, max_length=1000)
    audience: Audience = Audience.EVERYONE
    by_email: bool = Field(default=False, description="Also send it as an email.")


class AnnouncementRead(APIModel):
    id: int
    title: str
    message: str
    audience: Audience
    notified: int = Field(description="Accounts that got the notice in the app.")
    created_at: datetime
    withdrawn_at: datetime | None = None
    email_status: AlertEmailStatus
    email_total: int
    email_sent: int
    email_failed: int
    email_next_at: datetime | None = None
    email_problem: str | None = None


class AudienceRead(APIModel):
    audience: Audience
    people: int = Field(description="Accounts that get the notice.")
    emails: int = Field(description="How many of them an email can reach.")


class AnnouncementSetup(APIModel):
    """What the form has to know before anything is written."""

    emails_ready: bool
    needs_own_password: bool = Field(
        description="The administrator has the example password, so sending is locked."
    )
    audiences: list[AudienceRead]
