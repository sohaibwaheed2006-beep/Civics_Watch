"""News an administrator sends to everybody. Mounted under ``/announcements``.

For administrators only: everybody else gets an announcement as a notice.
Online, the demo administrator and one with the example password can look, but
not send.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, status

from app.api.deps import AdminUser, DbSession, PaginationDep, SettingsDep
from app.api.v1.endpoints.emergency import EmergencyAdmin
from app.core.enums import Audience
from app.schemas.announcement import (
    AnnouncementCreate,
    AnnouncementRead,
    AnnouncementSetup,
    AudienceRead,
)
from app.schemas.common import ErrorResponse, Page
from app.services.emergency import emergency_service
from app.services.messages import announcement_service, emergency_email

router = APIRouter(
    responses={
        status.HTTP_401_UNAUTHORIZED: {"model": ErrorResponse},
        status.HTTP_403_FORBIDDEN: {"model": ErrorResponse},
        status.HTTP_404_NOT_FOUND: {"model": ErrorResponse},
        status.HTTP_409_CONFLICT: {"model": ErrorResponse},
    }
)

AnnouncementId = Annotated[int, Path(ge=1)]


@router.get("", response_model=Page[AnnouncementRead], summary="Announcements so far")
def list_announcements(
    db: DbSession, admin: AdminUser, pagination: PaginationDep
) -> Page[AnnouncementRead]:
    items, total = announcement_service.list_announcements(
        db, offset=pagination.offset, limit=pagination.limit
    )
    return Page[AnnouncementRead].create(
        items=[AnnouncementRead.model_validate(item) for item in items],
        page=pagination.page,
        page_size=pagination.page_size,
        total_items=total,
    )


@router.get("/setup", response_model=AnnouncementSetup, summary="Who can be reached")
def get_setup(db: DbSession, admin: AdminUser, settings: SettingsDep) -> AnnouncementSetup:
    return AnnouncementSetup(
        emails_ready=announcement_service.can_email(settings),
        needs_own_password=emergency_service.is_locked(settings, admin),
        audiences=[
            AudienceRead(
                audience=audience,
                people=announcement_service.count_people(db, audience),
                emails=emergency_email.count_recipients(db, settings, audience),
            )
            for audience in Audience
        ],
    )


@router.post(
    "",
    response_model=AnnouncementRead,
    status_code=status.HTTP_201_CREATED,
    summary="Send an announcement",
)
def send(
    db: DbSession, admin: EmergencyAdmin, settings: SettingsDep, payload: AnnouncementCreate
) -> AnnouncementRead:
    return AnnouncementRead.model_validate(
        announcement_service.send(db, settings, actor=admin, **payload.model_dump())
    )


@router.post(
    "/{announcement_id}/withdraw", response_model=AnnouncementRead, summary="Take it back"
)
def withdraw(
    db: DbSession, admin: EmergencyAdmin, announcement_id: AnnouncementId
) -> AnnouncementRead:
    announcement = announcement_service.get_announcement(db, announcement_id)
    return AnnouncementRead.model_validate(announcement_service.withdraw(db, announcement))


@router.post(
    "/{announcement_id}/resume-emails",
    response_model=AnnouncementRead,
    summary="Send the remaining emails now",
)
def resume_emails(
    db: DbSession,
    admin: EmergencyAdmin,
    settings: SettingsDep,
    announcement_id: AnnouncementId,
) -> AnnouncementRead:
    announcement = announcement_service.get_announcement(db, announcement_id)
    return AnnouncementRead.model_validate(
        announcement_service.resume_emails(db, settings, announcement)
    )
