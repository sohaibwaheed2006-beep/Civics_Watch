"""Phones and browsers that show pop-ups while CivicWatch is closed."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow

__all__ = ["Device", "PushKey"]


class Device(Base):
    """One browser or phone of one account.

    A browser has an ``endpoint``, and the server sends to it. The Android app
    has a ``key_hash``, and asks for news itself. Neither needs a sign-in for
    that: a session ends after an hour, a flood does not wait for the next one.
    """

    __tablename__ = "devices"
    __table_args__ = ({"comment": "Browsers and phones that show pop-ups."},)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    endpoint: Mapped[str | None] = mapped_column(
        String(1000), nullable=True, unique=True, doc="Address at the browser's push service."
    )
    p256dh: Mapped[str | None] = mapped_column(
        String(100), nullable=True, doc="The browser's public key: only it can read a pop-up."
    )
    auth: Mapped[str | None] = mapped_column(String(40), nullable=True)
    key_hash: Mapped[str | None] = mapped_column(
        String(64), nullable=True, unique=True, doc="SHA-256 of the key the phone shows."
    )

    last_notification_id: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, doc="A browser has had everything up to this one."
    )
    failures: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, doc="Failed tries in a row."
    )
    retry_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class PushKey(Base):
    """The one key that tells push services the pop-ups come from this server.

    Made by the server the first time it is needed, so there is nothing to set
    up. Browsers remember it: with a new one, everybody has to switch pop-ups
    on again.
    """

    __tablename__ = "push_keys"
    __table_args__ = ({"comment": "Key for browser pop-ups (one row)."},)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    private_key: Mapped[str] = mapped_column(Text, nullable=False)
