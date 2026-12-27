"""Admin analytics endpoints. Mounted under ``/analytics``."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import AdminUser, DbSession, SettingsDep
from app.api.v1.endpoints.reports import to_summaries
from app.schemas.analytics import (
    CategoryBucket,
    DepartmentPerformanceRead,
    OverviewRead,
    StatusBucket,
    TimeBucket,
)
from app.schemas.common import ErrorResponse
from app.schemas.report import ReportSummary
from app.services.reports import analytics_service

router = APIRouter()

_ADMIN_ERRORS: dict[int | str, dict[str, object]] = {
    status.HTTP_401_UNAUTHORIZED: {"model": ErrorResponse},
    status.HTTP_403_FORBIDDEN: {"model": ErrorResponse},
}


@router.get(
    "/overview",
    response_model=OverviewRead,
    status_code=status.HTTP_200_OK,
    summary="High-level counters",
    responses=_ADMIN_ERRORS,
)
def overview(
    db: DbSession,
    admin: AdminUser,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
) -> OverviewRead:
    data = analytics_service.overview(db, date_from=date_from, date_to=date_to)
    return OverviewRead.model_validate(data)


@router.get(
    "/reports-by-status",
    response_model=list[StatusBucket],
    status_code=status.HTTP_200_OK,
    summary="Report counts by status",
    responses=_ADMIN_ERRORS,
)
def reports_by_status(
    db: DbSession,
    admin: AdminUser,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
) -> list[StatusBucket]:
    rows = analytics_service.reports_by_status(
        db, date_from=date_from, date_to=date_to
    )
    return [StatusBucket.model_validate(r) for r in rows]


@router.get(
    "/reports-by-category",
    response_model=list[CategoryBucket],
    status_code=status.HTTP_200_OK,
    summary="Report counts by category",
    responses=_ADMIN_ERRORS,
)
def reports_by_category(
    db: DbSession,
    admin: AdminUser,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
) -> list[CategoryBucket]:
    rows = analytics_service.reports_by_category(
        db, date_from=date_from, date_to=date_to
    )
    return [CategoryBucket.model_validate(r) for r in rows]


@router.get(
    "/reports-over-time",
    response_model=list[TimeBucket],
    status_code=status.HTTP_200_OK,
    summary="Reports created and finished per day",
    responses=_ADMIN_ERRORS,
)
def reports_over_time(
    db: DbSession,
    admin: AdminUser,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
) -> list[TimeBucket]:
    rows = analytics_service.reports_over_time(
        db, date_from=date_from, date_to=date_to
    )
    return [TimeBucket.model_validate(r) for r in rows]


@router.get(
    "/department-performance",
    response_model=list[DepartmentPerformanceRead],
    status_code=status.HTTP_200_OK,
    summary="Per-department throughput",
    responses=_ADMIN_ERRORS,
)
def department_performance(
    db: DbSession,
    admin: AdminUser,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
) -> list[DepartmentPerformanceRead]:
    rows = analytics_service.department_performance(
        db, date_from=date_from, date_to=date_to
    )
    return [DepartmentPerformanceRead.model_validate(r) for r in rows]


@router.get(
    "/overdue-reports",
    response_model=list[ReportSummary],
    status_code=status.HTTP_200_OK,
    summary="Open reports past their deadline",
    responses=_ADMIN_ERRORS,
)
def overdue_reports(
    db: DbSession,
    admin: AdminUser,
    settings: SettingsDep,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[ReportSummary]:
    items = analytics_service.overdue_reports(db, limit=limit)
    return to_summaries(db, items, {}, settings)
