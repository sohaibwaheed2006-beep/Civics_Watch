"""emergencies: hospitals, alerts and calls for help

Revision ID: 0008_emergency
Revises: 0007_rename_seeded_workers
Create Date: 2026-12-27

Only adds: five new tables and ``users.hospital_id``. Nothing that exists is
changed or removed.

The hospital list (``app/data/hospitals_pk.json``) is from OpenStreetMap and
under the Open Database License; the website names the source.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0008_emergency"
down_revision: Union[str, None] = "0007_rename_seeded_workers"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_HOSPITALS = Path(__file__).resolve().parents[2] / "data" / "hospitals_pk.json"
_TABLES = (
    "hospitals",
    "emergency_alerts",
    "emergency_settings",
    "sos_requests",
    "sos_events",
)


def _moment(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def upgrade() -> None:
    bind = op.get_bind()
    on_postgres = bind.dialect.name == "postgresql"

    hospitals = op.create_table(
        "hospitals",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("city", sa.String(100), nullable=True),
        sa.Column("address", sa.String(300), nullable=True),
        sa.Column("phone", sa.String(32), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("source_ref", sa.String(64), nullable=True),
        _moment("created_at"),
        _moment("updated_at"),
        sa.PrimaryKeyConstraint("id", name="pk_hospitals"),
        sa.UniqueConstraint("source_ref", name="uq_hospitals_source_ref"),
        comment="Hospitals. The first list is from OpenStreetMap (ODbL).",
    )
    op.create_index("ix_hospitals_name", "hospitals", ["name"])
    op.create_index("ix_hospitals_position", "hospitals", ["latitude", "longitude"])

    # Plain ALTER TABLE on both databases. Alembic's batch mode for SQLite
    # would copy and drop ``users``, taking everything that points at it along.
    if on_postgres:
        op.add_column("users", sa.Column("hospital_id", sa.Integer(), nullable=True))
        op.create_foreign_key(
            "fk_users_hospital_id_hospitals",
            "users",
            "hospitals",
            ["hospital_id"],
            ["id"],
            ondelete="SET NULL",
        )
    else:
        op.execute(
            "ALTER TABLE users ADD COLUMN hospital_id INTEGER "
            "CONSTRAINT fk_users_hospital_id_hospitals "
            "REFERENCES hospitals(id) ON DELETE SET NULL"
        )
    op.create_index("ix_users_hospital_id", "users", ["hospital_id"])

    op.create_table(
        "emergency_alerts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("title", sa.String(140), nullable=False),
        sa.Column("area", sa.String(200), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("written_by_ai", sa.Boolean(), nullable=False),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column("source_id", sa.String(200), nullable=True),
        sa.Column("source_url", sa.String(500), nullable=True),
        sa.Column("magnitude", sa.Float(), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("created_by_id", sa.Integer(), nullable=True),
        _moment("started_at"),
        _moment("expires_at"),
        _moment("announced_at", nullable=True),
        sa.Column("held_because", sa.String(300), nullable=True),
        _moment("ended_at", nullable=True),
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
            name="fk_emergency_alerts_created_by_id_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_emergency_alerts"),
        sa.UniqueConstraint("source_id", name="uq_emergency_alerts_source_id"),
        comment="Flood and earthquake alerts.",
    )
    op.create_index("ix_emergency_alerts_started_at", "emergency_alerts", ["started_at"])

    settings = op.create_table(
        "emergency_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("auto_alerts", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_emergency_settings"),
        comment="Emergency switches (one row).",
    )

    op.create_table(
        "sos_requests",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("citizen_id", sa.Integer(), nullable=False),
        sa.Column("alert_id", sa.Integer(), nullable=True),
        sa.Column("hospital_id", sa.Integer(), nullable=True),
        sa.Column("worker_id", sa.Integer(), nullable=True),
        sa.Column("need", sa.String(20), nullable=False),
        sa.Column("people_count", sa.Integer(), nullable=False),
        sa.Column("phone", sa.String(32), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("urgency", sa.String(20), nullable=False),
        sa.Column("summary", sa.String(200), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        _moment("given_at", nullable=True),
        _moment("escalated_at", nullable=True),
        _moment("accepted_at", nullable=True),
        _moment("closed_at", nullable=True),
        _moment("created_at"),
        _moment("updated_at"),
        sa.ForeignKeyConstraint(
            ["citizen_id"],
            ["users.id"],
            name="fk_sos_requests_citizen_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["alert_id"],
            ["emergency_alerts.id"],
            name="fk_sos_requests_alert_id_emergency_alerts",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["hospital_id"],
            ["hospitals.id"],
            name="fk_sos_requests_hospital_id_hospitals",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["worker_id"],
            ["users.id"],
            name="fk_sos_requests_worker_id_users",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sos_requests"),
        comment="Calls for medical help.",
    )
    op.create_index("ix_sos_requests_citizen_id", "sos_requests", ["citizen_id"])
    op.create_index("ix_sos_requests_status", "sos_requests", ["status"])
    op.create_index(
        "ix_sos_requests_hospital_status", "sos_requests", ["hospital_id", "status"]
    )
    is_open = sa.text("status IN ('sent', 'accepted')")
    op.create_index(
        "uq_sos_requests_open_citizen",
        "sos_requests",
        ["citizen_id"],
        unique=True,
        postgresql_where=is_open,
        sqlite_where=is_open,
    )

    op.create_table(
        "sos_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("sos_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("hospital_id", sa.Integer(), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        _moment("created_at"),
        sa.ForeignKeyConstraint(
            ["sos_id"],
            ["sos_requests.id"],
            name="fk_sos_events_sos_id_sos_requests",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name="fk_sos_events_actor_id_users",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["hospital_id"],
            ["hospitals.id"],
            name="fk_sos_events_hospital_id_hospitals",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sos_events"),
        comment="History and messages of calls for help.",
    )
    op.create_index("ix_sos_events_sos_id", "sos_events", ["sos_id"])

    # Every new table: see 0006 for why.
    if on_postgres:
        for table in _TABLES:
            op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")

    now = datetime.now(timezone.utc)
    op.bulk_insert(settings, [{"id": 1, "auto_alerts": True}])
    op.bulk_insert(
        hospitals,
        [
            {
                "source_ref": ref,
                "name": name,
                "city": city or None,
                "address": address or None,
                "phone": phone or None,
                "latitude": latitude,
                "longitude": longitude,
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
            for ref, name, city, address, phone, latitude, longitude in json.loads(
                _HOSPITALS.read_text(encoding="utf-8")
            )
        ],
    )


def downgrade() -> None:
    op.drop_table("sos_events")
    op.drop_table("sos_requests")
    op.drop_table("emergency_settings")
    op.drop_table("emergency_alerts")
    op.drop_index("ix_users_hospital_id", table_name="users")
    if op.get_bind().dialect.name == "postgresql":
        op.drop_constraint(
            "fk_users_hospital_id_hospitals", "users", type_="foreignkey"
        )
        op.drop_column("users", "hospital_id")
    # SQLite cannot drop a column that is part of a foreign key without
    # rebuilding ``users``, so there the empty column stays.
    op.drop_table("hospitals")
