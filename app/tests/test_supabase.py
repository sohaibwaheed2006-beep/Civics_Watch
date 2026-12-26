"""Tests for Supabase client initialization."""

from __future__ import annotations

import pytest

from app.core.config import get_settings
from app.core.supabase import (
    SupabaseConfigError,
    get_supabase_admin_client,
    get_supabase_client,
)


def test_supabase_client_raises_when_no_url(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", "")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "")
    get_settings.cache_clear()
    get_supabase_client.cache_clear()

    with pytest.raises(SupabaseConfigError, match="SUPABASE_URL is not configured"):
        get_supabase_client()


def test_supabase_admin_client_raises_when_no_secret_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://xyz.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "")
    get_settings.cache_clear()
    get_supabase_admin_client.cache_clear()

    with pytest.raises(SupabaseConfigError, match="SUPABASE_SECRET_KEY is not configured"):
        get_supabase_admin_client()

def test_admin_client_does_not_share_one_http2_connection(monkeypatch: pytest.MonkeyPatch) -> None:
    """Request threads share this client; over HTTP/2 their uploads fail at random."""
    monkeypatch.setenv("SUPABASE_URL", "https://xyz.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_not_a_real_key")
    get_settings.cache_clear()
    get_supabase_admin_client.cache_clear()
    try:
        session = get_supabase_admin_client().storage.session
        assert session._transport._pool._http2 is False
    finally:
        get_supabase_admin_client.cache_clear()
        get_settings.cache_clear()
