"""a new password for the demo accounts

Revision ID: 0011_new_demo_password
Revises: 0010_announcements
Create Date: 2027-01-02

The demo accounts shared "Password123!" (see 0005 and 0009). It is on every list
of leaked passwords, so browsers warned each tester who used the demo buttons.

Changes only accounts that end in @example.com and still have that password. A
real person's account is never touched, whatever its password is.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

from app.core.security import hash_password, verify_password

# revision identifiers, used by Alembic.
revision: str = "0011_new_demo_password"
down_revision: Union[str, None] = "0010_announcements"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD = "Password123!"
#: The same as DEMO_PASSWORD in app/services/accounts/demo_access.py.
_NEW = "Try-CivicWatch-2749"

_users = sa.table(
    "users",
    sa.column("id", sa.Integer),
    sa.column("email", sa.String),
    sa.column("password_hash", sa.String),
)


def _replace(old: str, new: str) -> None:
    bind = op.get_bind()
    demo = bind.execute(
        sa.select(_users.c.id, _users.c.password_hash).where(
            _users.c.email.like("%@example.com")
        )
    ).all()
    ids = [user_id for user_id, stored in demo if verify_password(old, stored)]
    if ids:
        bind.execute(
            _users.update()
            .where(_users.c.id.in_(ids))
            .values(password_hash=hash_password(new))
        )


def upgrade() -> None:
    _replace(_OLD, _NEW)


def downgrade() -> None:
    _replace(_NEW, _OLD)
