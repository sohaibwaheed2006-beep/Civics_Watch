"""The hospital list: searching, adding and correcting. Admin only."""

from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import UserRole
from app.core.exceptions import ConflictError, NotFoundError
from app.models.emergency import Hospital
from app.models.user import User
from app.schemas.emergency import HospitalCreate, HospitalUpdate

__all__ = ["add_hospital", "edit_hospital", "list_hospitals", "require_active_hospital"]

_STAFF_COUNT = (
    select(func.count(User.id))
    .where(
        User.hospital_id == Hospital.id,
        User.role == UserRole.WORKER,
        User.is_active.is_(True),
    )
    .correlate(Hospital)
    .scalar_subquery()
)


def list_hospitals(
    db: Session,
    *,
    search: str | None,
    connected: bool | None,
    offset: int,
    limit: int,
) -> tuple[list[tuple[Hospital, int]], int]:
    """One page as (hospital, staff accounts), those with staff first."""
    where = []
    if search:
        pattern = f"%{search.strip()}%"
        where.append(or_(Hospital.name.ilike(pattern), Hospital.city.ilike(pattern)))
    if connected is not None:
        where.append(_STAFF_COUNT > 0 if connected else _STAFF_COUNT == 0)
    total = db.scalar(select(func.count(Hospital.id)).where(*where)) or 0
    rows = db.execute(
        select(Hospital, _STAFF_COUNT)
        .where(*where)
        .order_by(_STAFF_COUNT.desc(), Hospital.name, Hospital.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return [(hospital, count) for hospital, count in rows], total


def require_active_hospital(db: Session, hospital_id: int) -> Hospital:
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise NotFoundError(f"Hospital {hospital_id} not found.")
    if not hospital.is_active:
        raise ConflictError("This hospital is switched off.")
    return hospital


def add_hospital(db: Session, payload: HospitalCreate) -> Hospital:
    hospital = Hospital(**payload.model_dump())
    db.add(hospital)
    db.commit()
    return hospital


def edit_hospital(
    db: Session, hospital_id: int, payload: HospitalUpdate
) -> tuple[Hospital, int]:
    """Changes only what was sent. Returns the hospital and how many staff it has."""
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise NotFoundError("Hospital not found.")
    for name, value in payload.model_dump(exclude_unset=True).items():
        if value is None and name in ("name", "latitude", "longitude", "is_active"):
            continue
        setattr(hospital, name, value)
    db.commit()
    count = db.scalar(select(_STAFF_COUNT).where(Hospital.id == hospital_id)) or 0
    return hospital, count
