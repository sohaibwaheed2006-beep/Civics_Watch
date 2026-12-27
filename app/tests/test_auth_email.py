"""Password-reset email flow.

Covers the two routes that back password recovery:
``POST /auth/forgot-password`` and ``POST /auth/reset-password``.

No email leaves the tests: the call to the website's Gmail function is caught
by the ``outbox`` fixture. The rules that matter: only a forgotten password
sends an email, requests must not leak which emails exist, a code must be
single-use and expire, and a sign-in token must never pass for a code.
"""

from __future__ import annotations

import re
from datetime import timedelta
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import (
    create_access_token,
    create_password_reset_code,
    password_reset_code_is_valid,
    read_password_reset_code,
)
from app.models.user import User
from app.services.accounts import auth_service


@pytest.fixture
def outbox(
    client: TestClient, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> list[dict[str, Any]]:
    """Gmail switched on, with every email caught instead of sent."""
    sent: list[dict[str, Any]] = []

    def post(url: str, **kwargs: Any) -> httpx.Response:
        sent.append({"url": url, **kwargs})
        return httpx.Response(200, request=httpx.Request("POST", url))

    with_gmail = settings.model_copy(
        update={
            "EMAIL_ENABLED": True,
            "PASSWORD_RESET_EMAIL_SECRET": "shared-secret",
            "FRONTEND_BASE_URL": "https://site.example",
        }
    )
    monkeypatch.setitem(
        client.app.dependency_overrides, get_settings, lambda: with_gmail
    )
    monkeypatch.setattr(httpx, "post", post)
    monkeypatch.setattr(auth_service, "_reset_emails_sent", {})
    return sent


def _user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    assert user is not None
    return user


# ---------------------------------------------------------------------------
# POST /forgot-password
# ---------------------------------------------------------------------------
def test_forgot_password_emails_a_code_that_works(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
    outbox: list[dict[str, Any]],
) -> None:
    response = client.post(
        f"{api_prefix}/auth/forgot-password",
        json={"email": citizen_payload["email"]},
    )

    assert response.status_code == 200, response.text
    [email] = outbox
    assert email["url"] == "https://site.example/api/password-reset-email"
    assert email["headers"] == {"Authorization": "Bearer shared-secret"}
    assert email["json"]["to"] == citizen_payload["email"]
    assert email["json"]["minutes"] == 30

    reset = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": email["json"]["code"], "new_password": "from-the-email-1"},
    )
    assert reset.status_code == 200, reset.text


def test_only_a_forgotten_password_sends_an_email(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    outbox: list[dict[str, Any]],
) -> None:
    """Registering, signing in, changing a password and signing out send none."""
    email, password = citizen_payload["email"], citizen_payload["password"]
    assert client.post(f"{api_prefix}/auth/register", json=citizen_payload).status_code == 201
    login = client.post(
        f"{api_prefix}/auth/login", json={"email": email, "password": password}
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    changed = client.post(
        f"{api_prefix}/auth/change-password",
        json={"current_password": password, "new_password": "another-password-1"},
        headers=headers,
    )
    assert changed.status_code == 200, changed.text
    assert client.post(f"{api_prefix}/auth/logout", headers=headers).status_code == 200

    assert outbox == []


def test_one_account_gets_three_reset_emails_an_hour_at_most(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
    outbox: list[dict[str, Any]],
) -> None:
    answers = [
        client.post(
            f"{api_prefix}/auth/forgot-password",
            json={"email": citizen_payload["email"]},
        )
        for _ in range(5)
    ]

    assert len(outbox) == 3
    # The answer never changes, or it would show that the account exists.
    assert {(answer.status_code, answer.text) for answer in answers} == {
        (200, answers[0].text)
    }


def test_forgot_password_survives_a_mail_failure(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
    outbox: list[dict[str, Any]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def refuse(url: str, **_: Any) -> httpx.Response:
        return httpx.Response(502, request=httpx.Request("POST", url))

    def time_out(url: str, **_: Any) -> httpx.Response:
        raise httpx.ConnectTimeout("too slow")

    for failure in (refuse, time_out):
        monkeypatch.setattr(httpx, "post", failure)
        response = client.post(
            f"{api_prefix}/auth/forgot-password",
            json={"email": citizen_payload["email"]},
        )
        assert response.status_code == 200, response.text


def test_forgot_password_says_so_when_email_is_off(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
) -> None:
    """The same 503 for every address: nobody waits, and nothing leaks."""
    for email in (citizen_payload["email"], "nobody@example.com"):
        response = client.post(
            f"{api_prefix}/auth/forgot-password", json={"email": email}
        )
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "service_unavailable"


def test_forgot_password_response_is_the_same_for_an_unknown_email(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
    outbox: list[dict[str, Any]],
) -> None:
    """The endpoint must not reveal whether an address has an account."""
    known = client.post(
        f"{api_prefix}/auth/forgot-password",
        json={"email": citizen_payload["email"]},
    )
    unknown = client.post(
        f"{api_prefix}/auth/forgot-password",
        json={"email": "nobody@example.com"},
    )

    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert [email["json"]["to"] for email in outbox] == [citizen_payload["email"]]


def test_forgot_password_rejects_an_invalid_email(
    client: TestClient, api_prefix: str
) -> None:
    response = client.post(
        f"{api_prefix}/auth/forgot-password", json={"email": "not-an-email"}
    )

    assert response.status_code == 422


# ---------------------------------------------------------------------------
# POST /reset-password
# ---------------------------------------------------------------------------
def test_reset_password_sets_a_new_working_password(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
    db: Session,
) -> None:
    user = _user(db, int(registered_citizen["id"]))
    code = create_password_reset_code(user.id, user.password_hash)

    response = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": code, "new_password": "a-brand-new-password"},
    )
    assert response.status_code == 200, response.text

    with_new = client.post(
        f"{api_prefix}/auth/login",
        json={"email": citizen_payload["email"], "password": "a-brand-new-password"},
    )
    with_old = client.post(
        f"{api_prefix}/auth/login",
        json={
            "email": citizen_payload["email"],
            "password": citizen_payload["password"],
        },
    )

    assert with_new.status_code == 200, with_new.text
    assert with_old.status_code == 401


def test_a_reset_code_is_single_use(
    client: TestClient,
    api_prefix: str,
    registered_citizen: dict[str, object],
    db: Session,
) -> None:
    """Once used, the same code must not reset the password again.

    The code covers the password hash it was made for; completing a reset
    changes the hash, so the code no longer matches.
    """
    user = _user(db, int(registered_citizen["id"]))
    code = create_password_reset_code(user.id, user.password_hash)

    first = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": code, "new_password": "a-brand-new-password"},
    )
    assert first.status_code == 200, first.text

    second = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": code, "new_password": "yet-another-password"},
    )
    assert second.status_code == 400
    assert second.json()["error"]["code"] == "bad_request"


def test_reset_password_rejects_an_expired_code(
    client: TestClient,
    api_prefix: str,
    registered_citizen: dict[str, object],
    db: Session,
) -> None:
    user = _user(db, int(registered_citizen["id"]))
    expired = create_password_reset_code(
        user.id, user.password_hash, age=timedelta(minutes=45)
    )

    response = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": expired, "new_password": "a-brand-new-password"},
    )

    assert response.status_code == 400


@pytest.mark.parametrize("minutes, works", [(0, True), (29, True), (41, False)])
def test_a_code_works_for_half_an_hour(minutes: int, works: bool) -> None:
    code = create_password_reset_code(7, "hash", age=timedelta(minutes=minutes))

    assert read_password_reset_code(code) == 7
    assert password_reset_code_is_valid(code, 7, "hash") is works


@pytest.mark.parametrize("user_id", [1, 29, 999_999, 5_000_000])
def test_a_code_can_be_typed_the_way_people_type(user_id: int) -> None:
    code = create_password_reset_code(user_id, "hash")

    assert re.fullmatch(r"[0-9A-Z]{4}(-[0-9A-Z]{1,4}){2,3}", code)
    for typed in (code.lower(), code.replace("-", " "), code.replace("0", "O").replace("1", "l")):
        assert read_password_reset_code(typed) == user_id
        assert password_reset_code_is_valid(typed, user_id, "hash")


def test_a_code_belongs_to_one_account_and_one_password() -> None:
    code = create_password_reset_code(7, "hash")

    assert not password_reset_code_is_valid(code, 8, "hash")
    assert not password_reset_code_is_valid(code, 7, "another hash")


@pytest.mark.parametrize(
    "wrong", ["x", "0000-0000-0000", "ZZZZ-ZZZZ-ZZZZ-ZZ", "ZZZZ-ZZZZ-ZZZZ-ZZZZ", "????-????-????", "é" * 12]
)
def test_reset_password_rejects_a_made_up_code(
    client: TestClient,
    api_prefix: str,
    registered_citizen: dict[str, object],
    wrong: str,
) -> None:
    response = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": wrong, "new_password": "a-brand-new-password"},
    )

    assert response.status_code == 400


def test_reset_password_rejects_a_sign_in_token(
    client: TestClient,
    api_prefix: str,
    registered_citizen: dict[str, object],
) -> None:
    """An access token must not be usable as a reset code."""
    access = create_access_token(int(registered_citizen["id"]))

    response = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": access, "new_password": "a-brand-new-password"},
    )

    assert response.status_code == 400


def test_reset_password_rejects_a_too_short_new_password(
    client: TestClient,
    api_prefix: str,
    registered_citizen: dict[str, object],
    db: Session,
) -> None:
    user = _user(db, int(registered_citizen["id"]))
    code = create_password_reset_code(user.id, user.password_hash)

    response = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": code, "new_password": "short"},
    )

    assert response.status_code == 422


def test_reset_password_fails_for_an_inactive_user(
    client: TestClient,
    api_prefix: str,
    registered_citizen: dict[str, object],
    db: Session,
) -> None:
    user = _user(db, int(registered_citizen["id"]))
    code = create_password_reset_code(user.id, user.password_hash)

    db.query(User).filter(User.id == user.id).update({"is_active": False})
    db.commit()

    response = client.post(
        f"{api_prefix}/auth/reset-password",
        json={"token": code, "new_password": "a-brand-new-password"},
    )

    assert response.status_code == 400


# ---------------------------------------------------------------------------
# Registration no longer sends a verification email / requires confirmation
# ---------------------------------------------------------------------------
def test_a_freshly_registered_user_can_log_in_immediately(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    registered_citizen: dict[str, object],
) -> None:
    """No email confirmation gate: register, then sign in right away."""
    response = client.post(
        f"{api_prefix}/auth/login",
        json={
            "email": citizen_payload["email"],
            "password": citizen_payload["password"],
        },
    )

    assert response.status_code == 200, response.text
    assert response.json()["access_token"]


# ---------------------------------------------------------------------------
# OpenAPI
# ---------------------------------------------------------------------------
def test_password_reset_routes_are_documented(
    client: TestClient, api_prefix: str
) -> None:
    paths = client.get("/openapi.json").json()["paths"]

    assert f"{api_prefix}/auth/forgot-password" in paths
    assert f"{api_prefix}/auth/reset-password" in paths
    # The email-verification routes were removed.
    assert f"{api_prefix}/auth/verify-email" not in paths
    assert f"{api_prefix}/auth/resend-verification" not in paths
