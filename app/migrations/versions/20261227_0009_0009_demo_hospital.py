"""a demo hospital with one account, for trying the app out

Revision ID: 0009_demo_hospital
Revises: 0008_emergency
Create Date: 2026-12-27

The sign-in page offers a demo account for every role, and until now there was
none for hospital staff. This adds "Demo Hospital" and hospital@example.com
with the same password as the other example accounts (see 0005).

Real people never see this hospital, and their calls never go to it
(``app/services/emergency/sos_service.py``).

Nothing happens where the account already exists.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

from app.core.security import hash_password

# revision identifiers, used by Alembic.
revision: str = "0009_demo_hospital"
down_revision: Union[str, None] = "0008_emergency"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_EMAIL = "hospital@example.com"
_SOURCE_REF = "demo:1"

_hospitals = sa.table(
    "hospitals",
    sa.column("id", sa.Integer),
    sa.column("name", sa.String),
    sa.column("city", sa.String),
    sa.column("address", sa.String),
    sa.column("latitude", sa.Float),
    sa.column("longitude", sa.Float),
    sa.column("is_active", sa.Boolean),
    sa.column("source_ref", sa.String),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
_users = sa.table(
    "users",
    sa.column("full_name", sa.String),
    sa.column("email", sa.String),
    sa.column("password_hash", sa.String),
    sa.column("role", sa.String),
    sa.column("is_active", sa.Boolean),
    sa.column("is_verified", sa.Boolean),
    sa.column("hospital_id", sa.Integer),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.execute(sa.select(_users.c.email).where(_users.c.email == _EMAIL)).first():
        return
    now = datetime.now(timezone.utc)
    bind.execute(
        _hospitals.insert().values(
            name="Demo Hospital",
            city="Lahore",
            address="Only for trying the app out. This is not a real hospital.",
            latitude=31.5204,
            longitude=74.3587,
            is_active=True,
            source_ref=_SOURCE_REF,
            created_at=now,
            updated_at=now,
        )
    )
    hospital_id = bind.execute(
        sa.select(_hospitals.c.id).where(_hospitals.c.source_ref == _SOURCE_REF)
    ).scalar_one()
    bind.execute(
        _users.insert().values(
            full_name="Dr. Kamran Yousaf",
            email=_EMAIL,
            password_hash=hash_password("Password123!"),
            role="worker",
            is_active=True,
            is_verified=True,
            hospital_id=hospital_id,
            created_at=now,
            updated_at=now,
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    hospital_id = bind.execute(
        sa.select(_hospitals.c.id).where(_hospitals.c.source_ref == _SOURCE_REF)
    ).scalar()
    if hospital_id is None:
        return
    bind.execute(
        _users.delete().where(
            _users.c.email == _EMAIL, _users.c.hospital_id == hospital_id
        )
    )
    bind.execute(_hospitals.delete().where(_hospitals.c.id == hospital_id))
