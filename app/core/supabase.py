"""The connection to Supabase, where the photos of reports are kept online.

The database of Supabase is not reached through this, but through
``DATABASE_URL`` (see :mod:`app.db.session`).
"""

from __future__ import annotations

from functools import lru_cache
from typing import TYPE_CHECKING

import httpx

from app.core.config import get_settings
from app.core.logging import get_logger

if TYPE_CHECKING:
    from supabase import Client

logger = get_logger(__name__)

__all__ = ["get_supabase_admin_client"]


class SupabaseConfigError(RuntimeError):
    """Raised when Supabase is invoked without necessary URL or credentials."""


def _create_client(url: str, key: str) -> "Client":
    """Build a client that request threads can safely share.

    The SDK's own HTTP client speaks HTTP/2 and sends every thread's request
    down one connection. Used from several threads at once, that connection gets
    dropped and photo uploads fail at random. Over HTTP/1.1 each request has a
    pooled connection to itself.
    """
    try:
        from supabase import ClientOptions, create_client
    except ImportError as exc:
        raise RuntimeError(
            "The 'supabase' package is not installed. Run 'pip install supabase'."
        ) from exc

    http = httpx.Client(http2=False, timeout=30.0, follow_redirects=True)
    return create_client(url, key, options=ClientOptions(httpx_client=http))


@lru_cache(maxsize=1)
def get_supabase_admin_client() -> "Client":
    """Return a cached admin Supabase client initialized with the secret key.

    Use strictly server-side for administrative actions, bypassing RLS.
    Never expose this client or secret key to the frontend.
    """
    settings = get_settings()
    if not settings.SUPABASE_URL:
        raise SupabaseConfigError(
            "SUPABASE_URL is not configured in settings / .env. "
            "Please set SUPABASE_URL=https://<project-id>.supabase.co"
        )

    if not settings.SUPABASE_SECRET_KEY:
        raise SupabaseConfigError(
            "SUPABASE_SECRET_KEY is not configured in settings / .env."
        )

    logger.info("Initializing Supabase Admin client for %s", settings.SUPABASE_URL)
    return _create_client(settings.SUPABASE_URL, settings.SUPABASE_SECRET_KEY)
