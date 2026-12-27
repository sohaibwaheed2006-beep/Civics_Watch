"""Schemas for pop-ups on phones and computers."""

from __future__ import annotations

from pydantic import Field

from app.schemas.common import APIModel

__all__ = ["BrowserCreate", "BrowserRemove", "PhoneRead", "PopupRead", "WebKeyRead"]


class WebKeyRead(APIModel):
    public_key: str = Field(description="For the browser's `applicationServerKey`.")


class BrowserCreate(APIModel):
    """What ``PushManager.subscribe()`` gives back."""

    endpoint: str = Field(min_length=10, max_length=1000)
    p256dh: str = Field(min_length=80, max_length=100)
    auth: str = Field(min_length=20, max_length=40)


class BrowserRemove(APIModel):
    endpoint: str = Field(min_length=10, max_length=1000)


class PhoneRead(APIModel):
    key: str = Field(description="Shown once. The phone sends it as `X-Device-Key`.")
    latest_id: int = Field(description="Everything up to this notice is old news.")


class PopupRead(APIModel):
    id: int
    title: str
    body: str
    is_urgent: bool = Field(description="A disaster or a call for help.")
