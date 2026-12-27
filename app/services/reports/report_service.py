"""Report creation, retrieval, update and vote tallies.

Owns:
  - creation (with AI/duplicate/deadline hooks)
  - listing with filters
  - citizen-side editing and deletion
  - vote add/remove and tally

Status transitions live in :mod:`app.services.reports.report_workflow_service` and are
NEVER triggered through a direct citizen patch.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from datetime import datetime
from typing import Sequence

from sqlalchemy import Select, and_, case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.enums import (
    NotificationType,
    ReportCategory,
    ReportPriority,
    ReportStatus,
    UserRole,
)
from app.core.exceptions import (
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
)
from app.core.logging import get_logger
from app.db.base import utcnow
from app.models.department import Department
from app.models.report import Report
from app.models.report_photo import ReportPhoto
from app.models.status_history import StatusHistory
from app.models.user import User
from app.models.vote import Vote
from app.schemas.report import ReportCreate, ReportModerate, ReportUpdate
from app.services.ai import ai_service
from app.services.messages import notification_service
from app.services.reports import (
    deadline_service,
    duplicate_detection_service,
    incident_cluster_service,
    routing_service,
    spam_filter_service,
)
from app.services.reports.deadline_service import OPEN_STATUSES

logger = get_logger(__name__)

__all__ = [
    "SORTABLE_FIELDS",
    "URGENCY_SORT",
    "create_report",
    "get_report",
    "list_reports",
    "list_map",
    "list_history",
    "list_photo_covers",
    "update_report",
    "moderate_report",
    "delete_report",
    "add_vote",
    "remove_vote",
    "vote_count",
    "has_voted",
    "find_duplicate_candidates",
]


#: Priority ranks that sort urgent → high → medium → low when ordered
#: descending. The DB column is a string, so a plain ORDER BY would sort
#: alphabetically ("high" < "low" < "medium" < "urgent") which is wrong.
_PRIORITY_RANK = case(
    {
        ReportPriority.URGENT.value: 4,
        ReportPriority.HIGH.value: 3,
        ReportPriority.MEDIUM.value: 2,
        ReportPriority.LOW.value: 1,
    },
    value=Report.priority,
    else_=0,
)

SORTABLE_FIELDS: dict[str, object] = {
    "id": Report.id,
    "created_at": Report.created_at,
    "updated_at": Report.updated_at,
    "priority": _PRIORITY_RANK,
    "status": Report.status,
    "deadline_at": Report.deadline_at,
}
DEFAULT_SORT_FIELD = "created_at"

#: ``sort_by`` value for "what should be done next": open work first, the
#: nearest (or most overdue) deadline on top, then priority.
URGENCY_SORT = "urgency"

_IS_OPEN = Report.status.in_(OPEN_STATUSES)
_URGENCY_ORDER = (
    case((_IS_OPEN, 0), else_=1),
    # Among open reports: a deadline beats no deadline, sooner beats later.
    case((and_(_IS_OPEN, Report.deadline_at.is_(None)), 1), else_=0),
    case((_IS_OPEN, Report.deadline_at), else_=None).asc(),
    _PRIORITY_RANK.desc(),
    # Finished reports have nothing left to rank them but how recent they are.
    Report.updated_at.desc(),
    Report.id.desc(),
)


def _route_department(
    db: Session, *, category: ReportCategory
) -> Department | None:
    """Compat shim: delegate to :mod:`routing_service` for category->dept."""
    return routing_service.suggest_department(db, category=category)


def create_report(
    db: Session, *, actor: User, payload: ReportCreate
) -> Report:
    """Create a report, triggering AI/duplicate/deadline enrichment safely."""
    # Two separate questions to the AI, a few seconds each. Asked together, the
    # citizen waits for the slower one instead of for both. Neither uses ``db``.
    with ThreadPoolExecutor(max_workers=1) as pool:
        spam_check = pool.submit(
            copy_context().run,
            spam_filter_service.assess_text,
            payload.title,
            payload.description,
        )
        priority = ai_service.suggest_priority(
            category=payload.category,
            title=payload.title,
            description=payload.description,
        )
    department = _route_department(db, category=payload.category)
    deadline = deadline_service.compute_deadline(
        priority=priority, department=department
    )

    report = Report(
        title=payload.title,
        description=payload.description,
        category=payload.category,
        priority=priority,
        status=ReportStatus.SUBMITTED,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_text=payload.location_text,
        citizen_id=actor.id,
        department_id=department.id if department else None,
        deadline_at=deadline,
    )
    db.add(report)
    db.flush()  # we need report.id for the history and photo keys

    # Spam / junk / abuse filter. Non-fatal: a filter failure must not block a
    # genuine citizen. High-confidence junk is auto-rejected (recorded as a
    # rejected report so an admin can still audit a false positive); the
    # borderline band is kept but flagged for review.
    auto_rejected = False
    try:
        verdict = spam_check.result()
        if verdict.score > 0:
            report.spam_score = verdict.score
            report.spam_reason = verdict.reason
        if verdict.is_spam:
            report.status = ReportStatus.REJECTED
            report.spam_flagged = True
            auto_rejected = True
        elif verdict.is_flagged:
            report.spam_flagged = True
    except Exception as exc:  # never block submission
        logger.warning("Spam filter skipped: %s", type(exc).__name__)

    # Optional AI: must not fail the submission.
    try:
        suggestion = ai_service.suggest_category(
            payload.title, payload.description
        )
        if suggestion is not None:
            report.ai_category = suggestion.category.value
            report.ai_confidence = suggestion.confidence
    except Exception as exc:  # sanitised log, no re-raise
        logger.warning(
            "AI category step skipped: %s", type(exc).__name__
        )

    # Duplicate detection + incident clustering. Non-fatal; the submission
    # must land even if the clustering pass raises.
    try:
        incident_cluster_service.attach_to_cluster(db, report=report)
        if report.duplicate_of_report_id is None:
            # Clustering did not fire; still record the best duplicate score
            # for the admin triage list.
            matches = duplicate_detection_service.find_duplicates(
                db,
                latitude=payload.latitude,
                longitude=payload.longitude,
                title=payload.title,
                description=payload.description,
                category=payload.category,
                exclude_report_id=report.id,
                limit=1,
            )
            if matches:
                top = matches[0]
                report.duplicate_score = top.score
                report.duplicate_of_report_id = top.report.id
    except Exception as exc:
        logger.warning(
            "Duplicate / cluster scan skipped: %s", type(exc).__name__
        )

    # Audit entry for the opening event. An auto-rejected report opens
    # directly in the rejected state with the spam reason on the record.
    if auto_rejected:
        db.add(
            StatusHistory(
                report_id=report.id,
                old_status=None,
                new_status=ReportStatus.REJECTED,
                changed_by_id=actor.id,
                note=(
                    "Closed by the automatic check: it does not describe a "
                    "problem city workers can fix."
                ),
            )
        )
        notification_service.create_notification(
            db,
            user_id=actor.id,
            notification_type=NotificationType.REJECTED,
            title="Report not accepted",
            message=(
                f'We could not find a street problem in report #{report.id}, '
                f'"{report.title}". If there is one, please send it again with '
                "a clear photo and a short description of what is wrong."
            ),
            report_id=report.id,
        )
        # The check can be wrong, and only a person can put that right.
        notification_service.notify_admins(
            db,
            notification_type=NotificationType.REJECTED,
            title="A report was closed automatically",
            message=(
                f'Report #{report.id}, "{report.title}", was closed by the '
                "automatic check. Open it if it looks real."
            ),
            report_id=report.id,
        )
    else:
        db.add(
            StatusHistory(
                report_id=report.id,
                old_status=None,
                new_status=ReportStatus.SUBMITTED,
                changed_by_id=actor.id,
                note="Report submitted.",
            )
        )
        notification_service.create_notification(
            db,
            user_id=actor.id,
            notification_type=NotificationType.REPORT_SUBMITTED,
            title="Report submitted",
            message=f'We have received report #{report.id}, "{report.title}".',
            report_id=report.id,
        )
        if report.priority == ReportPriority.URGENT:
            notification_service.notify_admins(
                db,
                notification_type=NotificationType.REPORT_SUBMITTED,
                title="Urgent report needs a worker",
                message=f'Report #{report.id}, "{report.title}", has just come in.',
                report_id=report.id,
                exclude_user_id=actor.id,
            )

    db.commit()
    db.refresh(report)
    logger.info(
        "Report created id=%s citizen=%s category=%s priority=%s status=%s spam=%.2f",
        report.id,
        actor.id,
        report.category.value,
        report.priority.value,
        report.status.value,
        report.spam_score or 0.0,
    )
    return report


def get_report(db: Session, report_id: int) -> Report:
    report = db.get(Report, report_id)
    if report is None:
        raise NotFoundError("Report not found.")
    return report


def _vote_count_map(
    db: Session, report_ids: Sequence[int]
) -> dict[int, int]:
    """The number of votes of several reports, with one question to the database."""
    if not report_ids:
        return {}
    stmt = (
        select(Vote.report_id, func.count(Vote.id))
        .where(Vote.report_id.in_(report_ids))
        .group_by(Vote.report_id)
    )
    return {row[0]: int(row[1]) for row in db.execute(stmt).all()}


def list_photo_covers(
    db: Session, report_ids: Sequence[int]
) -> dict[int, tuple[ReportPhoto, int]]:
    """First photo and photo count for each report that has any.

    One query for a whole page of reports, so list cards can show the real
    photo without a request per card.
    """
    if not report_ids:
        return {}
    stmt = (
        select(ReportPhoto)
        .where(ReportPhoto.report_id.in_(report_ids))
        .order_by(ReportPhoto.report_id, ReportPhoto.id)
    )
    covers: dict[int, tuple[ReportPhoto, int]] = {}
    for photo in db.execute(stmt).scalars():
        first, count = covers.get(photo.report_id, (photo, 0))
        covers[photo.report_id] = (first, count + 1)
    return covers


def _apply_filters(
    stmt: Select,
    *,
    status: Sequence[ReportStatus] | None,
    category: ReportCategory | None,
    priority: ReportPriority | None,
    department_id: int | None,
    assigned_worker_id: int | None,
    citizen_id: int | None,
    date_from: datetime | None,
    date_to: datetime | None,
    bbox: tuple[float, float, float, float] | None,
    search: str | None = None,
    unassigned: bool = False,
    overdue: bool = False,
) -> Select:
    """Adds only the filters that were given."""
    if status:
        stmt = stmt.where(Report.status.in_(status))
    if unassigned:
        stmt = stmt.where(Report.assigned_worker_id.is_(None))
    if overdue:
        stmt = stmt.where(
            Report.deadline_at.is_not(None),
            Report.deadline_at < utcnow(),
            _IS_OPEN,
        )
    if search:
        text = search.strip()
        pattern = f"%{text}%"
        matches = [
            Report.title.ilike(pattern),
            Report.description.ilike(pattern),
            Report.location_text.ilike(pattern),
        ]
        # "73" or "#73" is also a report number. Longer runs of digits do not
        # fit the id column.
        number = text.removeprefix("#")
        if number.isascii() and number.isdigit() and len(number) <= 9:
            matches.append(Report.id == int(number))
        stmt = stmt.where(or_(*matches))
    if category is not None:
        stmt = stmt.where(Report.category == category)
    if priority is not None:
        stmt = stmt.where(Report.priority == priority)
    if department_id is not None:
        stmt = stmt.where(Report.department_id == department_id)
    if assigned_worker_id is not None:
        stmt = stmt.where(Report.assigned_worker_id == assigned_worker_id)
    if citizen_id is not None:
        stmt = stmt.where(Report.citizen_id == citizen_id)
    if date_from is not None:
        stmt = stmt.where(Report.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(Report.created_at <= date_to)
    if bbox is not None:
        min_lat, min_lon, max_lat, max_lon = bbox
        stmt = stmt.where(
            and_(
                Report.latitude >= min_lat,
                Report.latitude <= max_lat,
                Report.longitude >= min_lon,
                Report.longitude <= max_lon,
            )
        )
    return stmt


def list_reports(
    db: Session,
    *,
    offset: int = 0,
    limit: int = 20,
    status: Sequence[ReportStatus] | None = None,
    category: ReportCategory | None = None,
    priority: ReportPriority | None = None,
    department_id: int | None = None,
    assigned_worker_id: int | None = None,
    citizen_id: int | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    bbox: tuple[float, float, float, float] | None = None,
    search: str | None = None,
    unassigned: bool = False,
    overdue: bool = False,
    sort_by: str | None = None,
    descending: bool = True,
) -> tuple[Sequence[Report], int, dict[int, int]]:
    """Paginated list + total count + vote counts for the current page."""
    base = _apply_filters(
        select(Report),
        status=status,
        category=category,
        priority=priority,
        department_id=department_id,
        assigned_worker_id=assigned_worker_id,
        citizen_id=citizen_id,
        date_from=date_from,
        date_to=date_to,
        bbox=bbox,
        search=search,
        unassigned=unassigned,
        overdue=overdue,
    )
    count_stmt = _apply_filters(
        select(func.count()).select_from(Report),
        status=status,
        category=category,
        priority=priority,
        department_id=department_id,
        assigned_worker_id=assigned_worker_id,
        citizen_id=citizen_id,
        date_from=date_from,
        date_to=date_to,
        bbox=bbox,
        search=search,
        unassigned=unassigned,
        overdue=overdue,
    )

    sort_key = sort_by or DEFAULT_SORT_FIELD
    column = SORTABLE_FIELDS.get(sort_key)
    if column is None:
        column = SORTABLE_FIELDS[DEFAULT_SORT_FIELD]
        sort_key = DEFAULT_SORT_FIELD
    order = column.desc() if descending else column.asc()  # type: ignore[union-attr]

    # With no sort asked for, urgent work comes first, which suits triage. A
    # client that names a column gets that column. Ties go to the newest.
    order_clauses: list[object] = [order]
    if sort_by is None:
        order_clauses.insert(0, _PRIORITY_RANK.desc())
    elif sort_key != DEFAULT_SORT_FIELD:
        order_clauses.append(Report.created_at.desc())
    order_clauses.append(Report.id.desc())
    if sort_by == URGENCY_SORT:
        order_clauses = list(_URGENCY_ORDER)
    items = (
        db.execute(
            base.order_by(*order_clauses).offset(offset).limit(limit)
        )
        .scalars()
        .all()
    )
    total = int(db.execute(count_stmt).scalar_one())
    votes = _vote_count_map(db, [r.id for r in items])
    return items, total, votes


def list_map(
    db: Session,
    *,
    bbox: tuple[float, float, float, float] | None = None,
    status: Sequence[ReportStatus] | None = None,
    category: ReportCategory | None = None,
    limit: int = 500,
) -> Sequence[Report]:
    """Reports for the map: everybody sees all of them."""
    stmt = _apply_filters(
        select(Report),
        status=status,
        category=category,
        priority=None,
        department_id=None,
        assigned_worker_id=None,
        citizen_id=None,
        date_from=None,
        date_to=None,
        bbox=bbox,
    )
    stmt = stmt.order_by(Report.id.desc()).limit(limit)
    return db.execute(stmt).scalars().all()


def list_history(db: Session, *, report_id: int) -> Sequence[StatusHistory]:
    stmt = (
        select(StatusHistory)
        .where(StatusHistory.report_id == report_id)
        .order_by(StatusHistory.created_at.asc(), StatusHistory.id.asc())
    )
    return db.execute(stmt).scalars().all()


def _citizen_can_edit(report: Report) -> bool:
    """A citizen can only amend their report while it is still ``submitted``."""
    return report.status == ReportStatus.SUBMITTED


def update_report(
    db: Session, *, actor: User, report_id: int, payload: ReportUpdate
) -> Report:
    """Owner-side edit. Only during the ``submitted`` window."""
    report = get_report(db, report_id)
    if report.citizen_id != actor.id and UserRole(actor.role) != UserRole.ADMIN:
        raise PermissionDeniedError(
            "You can only edit your own reports."
        )
    if UserRole(actor.role) != UserRole.ADMIN and not _citizen_can_edit(report):
        raise ConflictError(
            "Reports can only be edited while they are still 'submitted'."
        )

    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(report, field, value)
    db.commit()
    db.refresh(report)
    return report


def moderate_report(
    db: Session, *, admin: User, report_id: int, payload: ReportModerate
) -> Report:
    """Admin-only priority/department/note override.

    Does NOT change status (that path lives in the workflow service), so no
    citizen patch can indirectly flip the state.
    """
    if UserRole(admin.role) != UserRole.ADMIN:
        raise PermissionDeniedError("Only admins may moderate reports.")
    report = get_report(db, report_id)
    changes = payload.model_dump(exclude_unset=True)
    note = changes.pop("note", None)

    if "department_id" in changes:
        dep_id = changes["department_id"]
        if dep_id is not None:
            department = db.get(Department, dep_id)
            if department is None or not department.is_active:
                raise NotFoundError("Department not found.")
        report.department_id = dep_id
        # Reroute deadline if priority also changed, otherwise keep it.

    if "priority" in changes:
        report.priority = changes["priority"]
        new_deadline = deadline_service.compute_deadline(
            priority=report.priority, department=report.department
        )
        report.deadline_at = new_deadline

    if note:
        db.add(
            StatusHistory(
                report_id=report.id,
                old_status=report.status,
                new_status=report.status,
                changed_by_id=admin.id,
                note=note,
            )
        )

    db.commit()
    db.refresh(report)
    return report


def delete_report(db: Session, *, actor: User, report_id: int) -> None:
    """Delete a report.

    Admins may always delete; citizens may delete their own report only while
    it is still ``submitted``.
    """
    report = get_report(db, report_id)
    role = UserRole(actor.role)
    if role != UserRole.ADMIN:
        if report.citizen_id != actor.id:
            raise PermissionDeniedError(
                "You can only delete your own reports."
            )
        if not _citizen_can_edit(report):
            raise ConflictError(
                "Reports can only be deleted while they are still 'submitted'."
            )
    db.delete(report)
    db.commit()


# ---------------------------------------------------------------------------
# Votes
# ---------------------------------------------------------------------------
def vote_count(db: Session, *, report_id: int) -> int:
    stmt = (
        select(func.count())
        .select_from(Vote)
        .where(Vote.report_id == report_id)
    )
    return int(db.execute(stmt).scalar_one())


def has_voted(db: Session, *, report_id: int, user_id: int) -> bool:
    stmt = (
        select(func.count())
        .select_from(Vote)
        .where(Vote.report_id == report_id, Vote.user_id == user_id)
    )
    return bool(db.execute(stmt).scalar_one())


def add_vote(db: Session, *, report_id: int, user: User) -> int:
    """Idempotent upvote. Returns the current vote count."""
    report = get_report(db, report_id)
    if report.citizen_id == user.id:
        raise PermissionDeniedError("You cannot vote on your own report.")

    try:
        db.add(Vote(report_id=report.id, user_id=user.id))
        db.commit()
    except IntegrityError:
        db.rollback()
        # Already voted - treat as success.
    return vote_count(db, report_id=report.id)


def remove_vote(db: Session, *, report_id: int, user: User) -> int:
    """Idempotent down-vote (vote removal). Returns the current vote count."""
    get_report(db, report_id)  # 404 if the report is gone
    stmt = select(Vote).where(
        Vote.report_id == report_id, Vote.user_id == user.id
    )
    vote = db.execute(stmt).scalar_one_or_none()
    if vote is not None:
        db.delete(vote)
        db.commit()
    return vote_count(db, report_id=report_id)


def find_duplicate_candidates(
    db: Session, *, report_id: int, limit: int = 5
) -> list[duplicate_detection_service.DuplicateMatch]:
    """Other reports nearby that may be about the same problem."""
    report = get_report(db, report_id)
    return duplicate_detection_service.find_duplicates(
        db,
        latitude=report.latitude,
        longitude=report.longitude,
        title=report.title,
        description=report.description,
        category=report.category,
        exclude_report_id=report.id,
        limit=limit,
    )
