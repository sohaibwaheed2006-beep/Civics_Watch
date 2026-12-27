"""announcements by administrators, and pop-ups on phones and computers

Revision ID: 0010_announcements
Revises: 0009_demo_hospital
Create Date: 2026-12-27

Only adds: three new tables and ``notifications.announcement_id``. Nothing that
exists is changed or removed.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0010_announcements"
down_revision: Union[str, None] = "0009_demo_hospital"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_TABLES = ("announcements", "devices", "push_keys")


def _moment(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def upgrade() -> None:
    on_postgres = op.get_bind().dialect.name == "postgresql"

    op.create_table(
        "announcements",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("title", sa.String(100), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("audience", sa.String(20), nullable=False),
        sa.Column("notified", sa.Integer(), nullable=False),
        sa.Column("created_by_id", sa.Integer(), nullable=True),
        _moment("withdrawn_at", nullable=True),
        sa.Column("email_status", sa.String(20), nullable=False),
        sa.Column("email_total", sa.Integer(), nullable=False),
        sa.Column("email_sent", sa.Integer(), nullable=False),
        sa.Column("email_failed", sa.Integer(), nullable=False),
        sa.Column("email_last_user_id", sa.Integer(), nullable=False),
        sa.Column("email_tries", sa.Integer(), nullable=False),
        _moment("email_next_at", nullable=True),
        sa.Column("email_problem", sa.String(200), nullable=True),
        _moment("created_at"),
        _moment("updated_at"),
        sa.ForeignKeyConstraint(
            ["created_by_id"],
            ["users.id"],
            name="fk_announcements_created_by_id_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_announcements"),
        comment="News written by an administrator.",
    )

    # Plain ALTER TABLE on both databases, as in 0008.
    if on_postgres:
        op.add_column(
            "notifications", sa.Column("announcement_id", sa.Integer(), nullable=True)
        )
        op.create_foreign_key(
            "fk_notifications_announcement",
            "notifications",
            "announcements",
            ["announcement_id"],
            ["id"],
            ondelete="SET NULL",
        )
    else:
        op.execute(
            "ALTER TABLE notifications ADD COLUMN announcement_id INTEGER "
            "CONSTRAINT fk_notifications_announcement "
            "REFERENCES announcements(id) ON DELETE SET NULL"
        )
    op.create_index(
        "ix_notifications_announcement_id", "notifications", ["announcement_id"]
    )

    op.create_table(
        "devices",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("endpoint", sa.String(1000), nullable=True),
        sa.Column("p256dh", sa.String(100), nullable=True),
        sa.Column("auth", sa.String(40), nullable=True),
        sa.Column("key_hash", sa.String(64), nullable=True),
        sa.Column("last_notification_id", sa.Integer(), nullable=False),
        sa.Column("failures", sa.Integer(), nullable=False),
        _moment("retry_at", nullable=True),
        _moment("created_at"),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_devices_user_id_users", ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_devices"),
        sa.UniqueConstraint("endpoint", name="uq_devices_endpoint"),
        sa.UniqueConstraint("key_hash", name="uq_devices_key_hash"),
        comment="Browsers and phones that show pop-ups.",
    )
    op.create_index("ix_devices_user_id", "devices", ["user_id"])

    op.create_table(
        "push_keys",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("private_key", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_push_keys"),
        comment="Key for browser pop-ups (one row).",
    )

    # Every new table: see 0006 for why.
    if on_postgres:
        for table in _TABLES:
            op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("push_keys")
    op.drop_table("devices")
    op.drop_index("ix_notifications_announcement_id", table_name="notifications")
    if op.get_bind().dialect.name == "postgresql":
        op.drop_constraint(
            "fk_notifications_announcement", "notifications", type_="foreignkey"
        )
        op.drop_column("notifications", "announcement_id")
        op.drop_table("announcements")
    # SQLite cannot drop a column that is part of a foreign key without
    # rebuilding ``notifications``, so there both stay, unused.
