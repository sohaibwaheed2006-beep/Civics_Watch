"""Pop-ups on phones and computers. Mounted under ``/devices``.

A browser or phone is added by somebody who is signed in. From then on a phone
asks for news with its own key, because a sign-in is over after an hour.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Header, Query, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.common import ErrorResponse, MessageResponse
from app.schemas.device import (
    BrowserCreate,
    BrowserRemove,
    PhoneRead,
    PopupRead,
    WebKeyRead,
)
from app.services.messages import popup_service

router = APIRouter(responses={status.HTTP_401_UNAUTHORIZED: {"model": ErrorResponse}})

DeviceKey = Annotated[str, Header(alias="X-Device-Key", min_length=20, max_length=100)]


@router.get("/web-key", response_model=WebKeyRead, summary="The key browsers ask for")
def web_key(db: DbSession, user: CurrentUser) -> WebKeyRead:
    return WebKeyRead(public_key=popup_service.public_key(db))


@router.post(
    "/web",
    response_model=MessageResponse,
    summary="Show my pop-ups in this browser",
    responses={status.HTTP_400_BAD_REQUEST: {"model": ErrorResponse}},
)
def add_browser(db: DbSession, user: CurrentUser, payload: BrowserCreate) -> MessageResponse:
    popup_service.add_browser(db, user, **payload.model_dump())
    return MessageResponse(message="Pop-ups are on in this browser.")


@router.post(
    "/web/remove", response_model=MessageResponse, summary="No more pop-ups in this browser"
)
def remove_browser(
    db: DbSession, user: CurrentUser, payload: BrowserRemove
) -> MessageResponse:
    popup_service.remove_browser(db, user, payload.endpoint)
    return MessageResponse(message="Pop-ups are off in this browser.")


@router.post(
    "/phone",
    response_model=PhoneRead,
    status_code=status.HTTP_201_CREATED,
    summary="Show my pop-ups on this phone",
)
def add_phone(db: DbSession, user: CurrentUser) -> PhoneRead:
    key, latest_id = popup_service.add_phone(db, user)
    return PhoneRead(key=key, latest_id=latest_id)


@router.get(
    "/phone/news",
    response_model=list[PopupRead],
    summary="What this phone has not shown yet (with its key, no sign-in)",
)
def phone_news(
    db: DbSession, key: DeviceKey, after: Annotated[int, Query(ge=0)] = 0
) -> list[PopupRead]:
    return [PopupRead.model_validate(item) for item in popup_service.news_for_phone(db, key, after)]


@router.delete(
    "/phone", response_model=MessageResponse, summary="No more pop-ups on this phone"
)
def remove_phone(db: DbSession, key: DeviceKey) -> MessageResponse:
    popup_service.remove_phone(db, key)
    return MessageResponse(message="Pop-ups are off on this phone.")
