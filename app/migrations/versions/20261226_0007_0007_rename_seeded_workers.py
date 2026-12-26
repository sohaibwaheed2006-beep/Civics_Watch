"""rename five seeded field workers

Revision ID: 0007_rename_seeded_workers
Revises: 0006_enable_rls
Create Date: 2026-12-26

Databases created before this change hold five example workers under their old
names. This gives them the names that 0005 uses now. An account whose name was
edited since is left alone, and a new database has nothing to rename.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0007_rename_seeded_workers"
down_revision: Union[str, None] = "0006_enable_rls"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

#: (old email, old name, new email, new name)
_RENAMED: tuple[tuple[str, str, str, str], ...] = (
    ("elena.worker@example.com", "Elena Rostova", "adrian.worker@example.com", "Adrian Rostov"),
    ("priya.worker@example.com", "Priya Nair", "rohan.worker@example.com", "Rohan Nair"),
    ("amara.worker@example.com", "Amara Okafor", "emeka.worker@example.com", "Emeka Okafor"),
    ("fatima.worker@example.com", "Fatima Zahra", "bilal.worker@example.com", "Bilal Ahmed"),
    ("grace.worker@example.com", "Grace Kim", "daniel.worker@example.com", "Daniel Kim"),
)


def upgrade() -> None:
    bind = op.get_bind()
    for old_email, old_name, new_email, new_name in _RENAMED:
        taken = bind.execute(
            sa.text("SELECT 1 FROM users WHERE LOWER(email) = :email LIMIT 1"),
            {"email": new_email},
        ).first()
        if taken:
            continue
        bind.execute(
            sa.text(
                "UPDATE users SET email = :new_email, full_name = :new_name "
                "WHERE LOWER(email) = :old_email AND full_name = :old_name"
            ),
            {
                "new_email": new_email,
                "new_name": new_name,
                "old_email": old_email,
                "old_name": old_name,
            },
        )


def downgrade() -> None:
    # Names only: 0005 removes these accounts by the emails they have now.
    pass
