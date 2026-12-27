"""All tables in one place, for Alembic (the tool that changes the database).

Importing :mod:`app.models` loads every model, and each one adds its table to
``Base.metadata``. Without that step Alembic would see an empty list and write
a migration that drops all the tables.
"""

from __future__ import annotations

import app.models  # noqa: F401  (loading them is the point)
from app.db.base import Base

__all__ = ["target_metadata"]

#: What Alembic compares with the real database.
target_metadata = Base.metadata
