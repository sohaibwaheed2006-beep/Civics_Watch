"""News an administrator sends by hand: who gets it, how, and who may send it."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.enums import Audience, UserRole
from app.models.announcement import Announcement
from app.models.notification import Notification
from app.services.emergency import emergency_service
from app.services.messages import emergency_email
from app.tests.test_emergency_alerts import _drain, _event, _Website, mail_settings  # noqa: F401

NEWS = {
    "title": "Clean-up day on Sunday",
    "message": "We meet at 9 AM at the park gate.\n\nGloves and bags are there.",
}


@pytest.fixture
def base(api_prefix) -> str:
    return f"{api_prefix}/announcements"


@pytest.fixture
def with_email(client, mail_settings):  # noqa: F811
    """The server as it runs online: email set up and the loops on."""
    ready = mail_settings.model_copy(update={"EMERGENCY_WATCH_ENABLED": True})
    client.app.dependency_overrides[get_settings] = lambda: ready
    yield ready
    client.app.dependency_overrides.clear()


def _titles(db, user) -> list[str]:
    return list(
        db.scalars(select(Notification.title).where(Notification.user_id == user.id))
    )


@pytest.mark.parametrize(
    ("audience", "who"),
    [("everyone", "admin citizen worker"), ("citizens", "citizen"), ("workers", "worker")],
)
def test_it_reaches_whom_the_administrator_chose(
    db, client, base, admin_headers, make_user, audience, who
) -> None:
    people = {
        "citizen": make_user(email="c@example.com"),
        "worker": make_user(email="w@example.com", role=UserRole.WORKER),
        "admin": make_user(email="a@example.com", role=UserRole.ADMIN),
    }
    gone = make_user(email="gone@example.com", is_active=False)

    answer = client.post(base, headers=admin_headers, json=NEWS | {"audience": audience})

    assert answer.status_code == 201, answer.text
    got = [name for name, user in people.items() if _titles(db, user) == [NEWS["title"]]]
    assert sorted(got) == who.split()
    assert _titles(db, gone) == []
    # The administrator who sent it is one of "everyone" too.
    assert answer.json()["notified"] == len(got) + (audience == "everyone")
    assert answer.json()["email_status"] == "off"


def test_a_citizen_sees_it_as_a_notice(client, api_prefix, base, admin_headers, auth_headers) -> None:
    client.post(base, headers=admin_headers, json=NEWS)
    (notice,) = client.get(f"{api_prefix}/notifications", headers=auth_headers).json()["items"]
    assert notice["notification_type"] == "announcement"
    assert notice["message"] == NEWS["message"]
    assert client.get(base, headers=auth_headers).status_code == 403


def test_only_an_administrator_sends(client, base, auth_headers, worker_headers) -> None:
    for headers in (auth_headers, worker_headers):
        assert client.post(base, headers=headers, json=NEWS).status_code == 403
        assert client.get(f"{base}/setup", headers=headers).status_code == 403
    assert client.post(base, json=NEWS).status_code == 401


def test_online_the_demo_administrator_only_looks(client, base, make_user, login) -> None:
    live = get_settings().model_copy(update={"APP_ENV": "production"})
    client.app.dependency_overrides[get_settings] = lambda: live
    try:
        make_user(email="demo@example.com", role=UserRole.ADMIN)
        make_user(email="public@city.pk", role=UserRole.ADMIN, password="Password123!")
        make_user(email="own@city.pk", role=UserRole.ADMIN)
        for headers, may in (
            (login("demo@example.com"), False),
            (login("public@city.pk", "Password123!"), False),
            (login("own@city.pk"), True),
        ):
            assert client.get(base, headers=headers).status_code == 200
            setup = client.get(f"{base}/setup", headers=headers).json()
            assert setup["needs_own_password"] is not may
            sent = client.post(base, headers=headers, json=NEWS)
            assert sent.status_code == (201 if may else 403)
    finally:
        client.app.dependency_overrides.clear()


@pytest.mark.parametrize(
    "wrong", [{"title": "Hi"}, {"message": "Short"}, {"message": "x" * 1001}, {"audience": "all"}]
)
def test_what_cannot_be_sent(client, base, admin_headers, wrong) -> None:
    assert client.post(base, headers=admin_headers, json=NEWS | wrong).status_code == 422


def test_a_second_press_sends_nothing_twice(db, client, base, admin_headers, make_user) -> None:
    citizen = make_user(email="c@example.com")
    assert client.post(base, headers=admin_headers, json=NEWS).status_code == 201
    assert client.post(base, headers=admin_headers, json=NEWS).status_code == 409
    assert len(_titles(db, citizen)) == 1


def test_taking_it_back_removes_the_notices(
    db, client, base, admin_headers, make_user
) -> None:
    citizen = make_user(email="c@example.com")
    first = client.post(base, headers=admin_headers, json=NEWS).json()
    client.post(base, headers=admin_headers, json=NEWS | {"title": "No water on Monday"})

    back = client.post(f"{base}/{first['id']}/withdraw", headers=admin_headers)

    assert back.status_code == 200 and back.json()["withdrawn_at"]
    assert _titles(db, citizen) == ["No water on Monday"]
    again = client.post(f"{base}/{first['id']}/withdraw", headers=admin_headers)
    assert again.status_code == 409
    listed = client.get(base, headers=admin_headers).json()["items"]
    assert [item["title"] for item in listed] == ["No water on Monday", NEWS["title"]]
    # Now the corrected text may go out at once.
    assert client.post(base, headers=admin_headers, json=NEWS).status_code == 201
    assert client.post(f"{base}/99999/withdraw", headers=admin_headers).status_code == 404


# ---------------------------------------------------------------------------
# By email
# ---------------------------------------------------------------------------
def test_the_email_goes_to_the_same_people(
    db, client, base, admin_headers, make_user, monkeypatch, with_email
) -> None:
    website = _Website(monkeypatch)
    for i in range(3):
        make_user(email=f"c{i}@mail.pk")
    make_user(email="w@mail.pk", role=UserRole.WORKER)

    setup = client.get(f"{base}/setup", headers=admin_headers).json()
    assert setup["emails_ready"] is True
    assert {a["audience"]: (a["people"], a["emails"]) for a in setup["audiences"]} == {
        "everyone": (5, 4),
        "citizens": (3, 3),
        "workers": (1, 1),
    }
    sent = client.post(
        base, headers=admin_headers, json=NEWS | {"audience": "citizens", "by_email": True}
    ).json()
    assert (sent["email_status"], sent["email_total"]) == ("sending", 3)
    _drain(db, with_email)

    assert website.to == ["c0@mail.pk", "c1@mail.pk", "c2@mail.pk"]
    assert website.body["title"] == NEWS["title"]
    assert website.body["message"] == NEWS["message"]
    assert website.body["source"].startswith("Sent by the CivicWatch administrators on ")
    # Nothing about emergencies.
    assert not {"advice", "numbers"} & set(website.body)
    (listed,) = client.get(base, headers=admin_headers).json()["items"]
    assert (listed["email_status"], listed["email_sent"]) == ("done", 3)


def test_email_needs_a_server_that_can_send(client, base, admin_headers, db) -> None:
    assert client.get(f"{base}/setup", headers=admin_headers).json()["emails_ready"] is False
    refused = client.post(base, headers=admin_headers, json=NEWS | {"by_email": True})
    assert refused.status_code == 409
    assert db.scalar(select(Announcement.id)) is None


def test_taking_it_back_stops_the_emails(
    db, client, base, admin_headers, make_user, monkeypatch, with_email
) -> None:
    website = _Website(monkeypatch)
    make_user(email="c@mail.pk")
    sent = client.post(base, headers=admin_headers, json=NEWS | {"by_email": True}).json()
    back = client.post(f"{base}/{sent['id']}/withdraw", headers=admin_headers).json()
    _drain(db, with_email)
    assert website.to == [] and back["email_status"] == "stopped"
    resumed = client.post(f"{base}/{sent['id']}/resume-emails", headers=admin_headers)
    assert resumed.status_code == 409


def test_a_warning_goes_before_news(
    db, client, base, admin_headers, make_user, monkeypatch, with_email
) -> None:
    make_user(email="c@mail.pk")
    website = _Website(monkeypatch)
    website.answer = lambda to: {"handled": 0, "failed": 0, "limit": True}
    news = client.post(base, headers=admin_headers, json=NEWS | {"by_email": True}).json()
    alert = emergency_service.handle_event(db, with_email, _event())

    assert emergency_email.send_next_batch(db, with_email) is False
    assert website.body["title"] == alert.title
    # Gmail's limit is reached: the news must not take the first free place.
    website.body = None
    website.answer = None
    assert emergency_email.send_next_batch(db, with_email) is False
    assert website.body is None

    emergency_service.resume_emails(db, with_email, alert)
    _drain(db, with_email)
    assert website.to == ["c@mail.pk", "c@mail.pk"]
    assert website.body["title"] == news["title"]


def test_emails_that_stopped_can_go_on(
    db, client, base, admin_headers, make_user, monkeypatch, with_email
) -> None:
    make_user(email="c@mail.pk")
    boss = make_user(email="boss@example.com", role=UserRole.ADMIN)
    website = _Website(monkeypatch)
    website.answer = lambda to: 502
    sent = client.post(
        base, headers=admin_headers, json=NEWS | {"audience": "citizens", "by_email": True}
    ).json()
    news = db.get(Announcement, sent["id"])
    for _ in range(10):
        news.email_next_at = None
        db.commit()
        emergency_email.send_next_batch(db, with_email)
    assert news.email_status == "stopped"
    assert _titles(db, boss) == ["Announcement emails have stopped"]

    website.answer = None
    resumed = client.post(f"{base}/{news.id}/resume-emails", headers=admin_headers)
    assert resumed.status_code == 200
    _drain(db, with_email)
    assert website.to == ["c@mail.pk"]


def test_the_email_over_smtp_says_the_same() -> None:
    news = Announcement(
        title="Clean-up <day>",
        message="We meet at 9 AM.\n\nBring <gloves>.",
        audience=Audience.EVERYONE,
        created_at=datetime(2026, 12, 27, 4, 5, tzinfo=timezone.utc),
    )
    subject, text, html = emergency_email._compose(news)
    assert subject == news.title
    assert news.message in text
    for part in (text, html):
        assert "27 December 2026, 9:05 AM" in part
        assert "1122" not in part and "SOS" not in part and "http" not in part
    assert "<gloves>" not in html and "<day>" not in html
