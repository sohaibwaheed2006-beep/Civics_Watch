"""News an administrator sends to everybody, all citizens or all workers."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import Audience
from app.db.base import Base, TimestampMixin
from app.models.email_progress import EmailProgress, choice

__all__ = ["Announcement"]


class Announcement(EmailProgress, TimestampMixin, Base):
    """One message about something that is not a natural disaster."""

    __tablename__ = "announcements"
    __table_args__ = ({"comment": "News written by an administrator."},)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(100), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    audience: Mapped[Audience] = mapped_column(choice(Audience), nullable=False)
    notified: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, doc="Accounts that got the notice in the app."
    )
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    withdrawn_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        doc="Taken back: the notices are gone and no more emails go out.",
    )
