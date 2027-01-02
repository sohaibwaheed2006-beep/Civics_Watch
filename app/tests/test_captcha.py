"""The "are you human?" check on register, login and forgot-password.

Cloudflare is never called: the ``cloudflare`` fixture answers in its place.
"""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.models.user import User
from app.tests.conftest import SEED_PASSWORD


class Cloudflare:
    """Accepts "good" once, like the real one, and refuses everything else."""

    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self.failure: Exception | None = None
        self.page: str | None = None

    def post(self, url: str, **kwargs: Any) -> httpx.Response:
        self.calls.append({"url": url, **kwargs})
        request = httpx.Request("POST", url)
        if self.failure:
            raise self.failure
        if self.page is not None:
            return httpx.Response(502, text=self.page, request=request)
        token = kwargs["data"]["response"]
        used = [call["data"]["response"] for call in self.calls[:-1]]
        if token == "good" and token not in used:
            return httpx.Response(200, json={"success": True}, request=request)
        return httpx.Response(
            200,
            json={"success": False, "error-codes": ["timeout-or-duplicate"]},
            request=request,
        )


@pytest.fixture
def cloudflare(
    client: TestClient, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> Cloudflare:
    """The check switched on. The stray spaces are what copying a key adds."""
    checked = settings.model_copy(
        update={
            "TURNSTILE_SECRET_KEY": " the-secret ",
            "EMAIL_ENABLED": True,
            "PASSWORD_RESET_EMAIL_SECRET": "shared-secret",
            "FRONTEND_BASE_URL": "https://site.example",
        }
    )
    monkeypatch.setitem(
        client.app.dependency_overrides, get_settings, lambda: checked
    )
    fake = Cloudflare()
    monkeypatch.setattr(httpx, "post", fake.post)
    return fake


def _bodies(citizen_payload: dict[str, str]) -> dict[str, dict[str, str]]:
    return {
        "register": citizen_payload,
        "login": {"email": "someone@example.com", "password": SEED_PASSWORD},
        "forgot-password": {"email": "nobody@example.com"},
    }


@pytest.mark.parametrize("route, success", [("register", 201), ("login", 200), ("forgot-password", 200)])
def test_a_confirmed_answer_lets_people_through_once(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    make_user,
    cloudflare: Cloudflare,
    route: str,
    success: int,
) -> None:
    make_user(email="someone@example.com")
    body = {**_bodies(citizen_payload)[route], "captcha_token": "good"}

    first = client.post(f"{api_prefix}/auth/{route}", json=body)
    again = client.post(f"{api_prefix}/auth/{route}", json=body)

    assert first.status_code == success, first.text
    assert again.status_code == 400
    assert cloudflare.calls[0]["url"] == "https://challenges.cloudflare.com/turnstile/v0/siteverify"
    assert cloudflare.calls[0]["data"] == {"secret": "the-secret", "response": "good"}


@pytest.mark.parametrize("route", ["register", "login", "forgot-password"])
@pytest.mark.parametrize("token", [None, "", "made-up"])
def test_nobody_gets_through_without_one(
    client: TestClient,
    api_prefix: str,
    citizen_payload: dict[str, str],
    make_user,
    db: Session,
    cloudflare: Cloudflare,
    route: str,
    token: str | None,
) -> None:
    make_user(email="someone@example.com")
    body: dict[str, Any] = dict(_bodies(citizen_payload)[route])
    if token is not None:
        body["captcha_token"] = token

    response = client.post(f"{api_prefix}/auth/{route}", json=body)

    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "bad_request"
    assert "human check" in error["message"]
    assert db.query(User).filter_by(email=citizen_payload["email"]).count() == 0


@pytest.mark.parametrize("trouble", ["timeout", "error page"])
def test_nobody_gets_through_while_cloudflare_is_silent(
    client: TestClient,
    api_prefix: str,
    make_user,
    cloudflare: Cloudflare,
    trouble: str,
) -> None:
    make_user(email="someone@example.com")
    if trouble == "timeout":
        cloudflare.failure = httpx.ConnectTimeout("too slow")
    else:
        cloudflare.page = "<html>Bad gateway</html>"

    response = client.post(
        f"{api_prefix}/auth/login",
        json={
            "email": "someone@example.com",
            "password": SEED_PASSWORD,
            "captcha_token": "good",
        },
    )

    assert response.status_code == 400


def test_without_a_key_nobody_is_asked(
    client: TestClient, api_prefix: str, make_user, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A website that already shows the box works with a server that does not check."""

    def never(*_: Any, **__: Any) -> httpx.Response:
        raise AssertionError("Cloudflare must not be called")

    monkeypatch.setattr(httpx, "post", never)
    make_user(email="someone@example.com")

    for extra in ({}, {"captcha_token": "anything"}):
        response = client.post(
            f"{api_prefix}/auth/login",
            json={"email": "someone@example.com", "password": SEED_PASSWORD, **extra},
        )
        assert response.status_code == 200, response.text
