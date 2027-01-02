"""The demo accounts are open to everybody, so online they must not reach real people."""

from __future__ import annotations

from importlib import import_module

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import select

from app.api.v1.endpoints import reports as report_endpoints
from app.core.config import PROJECT_DIR, get_settings
from app.core.enums import UserRole
from app.core.exceptions import UnprocessableEntityError
from app.core.security import verify_password
from app.db.session import get_engine
from app.models.emergency import Hospital
from app.models.notification import Notification
from app.models.user import User
from app.services.accounts import demo_access
from app.services.emergency import sos_service

HERE = {"latitude": 31.5204, "longitude": 74.3587}
KARACHI = {"latitude": 24.8607, "longitude": 67.0011}
CALL = {"need": "injured", "people_count": 2, "phone": "0300 1234567", **HERE}
REPORT = {
    "title": "Deep pothole on the road",
    "description": "A deep pothole in the middle of the main road near the school.",
    "category": "road_damage",
    **HERE,
}


@pytest.fixture
def online(client, monkeypatch):
    """The same server, as it runs on the internet."""
    live = get_settings().model_copy(update={"APP_ENV": "production"})
    client.app.dependency_overrides[get_settings] = lambda: live
    monkeypatch.setattr(report_endpoints, "get_settings", lambda: live)
    yield client
    client.app.dependency_overrides.clear()


@pytest.fixture
def people(make_user, login, db):
    """A demo and a real account of every kind, and their sign-in headers."""
    demo_hospital = Hospital(name="Demo Hospital", source_ref="demo:1", **HERE)
    real_hospital = Hospital(name="Real Hospital", latitude=31.53, longitude=74.36)
    db.add_all([demo_hospital, real_hospital])
    db.commit()
    made = {}
    for world, domain, hospital in (
        ("demo", "example.com", demo_hospital),
        ("real", "city.gov.pk", real_hospital),
    ):
        for name, role in (
            ("citizen", UserRole.CITIZEN),
            ("doctor", UserRole.WORKER),
            ("admin", UserRole.ADMIN),
        ):
            user = make_user(email=f"{name}@{domain}", role=role, full_name=f"{world} {name}")
            user.phone = "0300 7654321"
            if name == "doctor":
                user.hospital_id = hospital.id
            db.commit()
            made[f"{world} {name}"] = user, login(user.email)
    return made


def _told(db, user) -> int:
    return len(db.scalars(select(Notification).where(Notification.user_id == user.id)).all())


def test_a_real_and_a_demo_call_never_meet(db, online, api_prefix, people) -> None:
    sos = f"{api_prefix}/emergency/sos"
    hospitals = {}
    for world in ("demo", "real"):
        sent = online.post(sos, headers=people[f"{world} citizen"][1], json=CALL)
        assert sent.status_code == 201, sent.text
        hospitals[world] = sent.json()["hospital"]["name"]
    assert hospitals == {"demo": "Demo Hospital", "real": "Real Hospital"}

    for world, other in (("demo", "real"), ("real", "demo")):
        for role in ("doctor", "admin"):
            headers = people[f"{world} {role}"][1]
            seen = online.get(sos, headers=headers).json()["items"]
            assert [call["citizen_name"] for call in seen] == [f"{world} citizen"]
            now = online.get(f"{api_prefix}/emergency/now", headers=headers).json()
            assert now["open_calls"] == 1
            theirs = online.get(sos, headers=people[f"{other} {role}"][1]).json()["items"][0]
            assert online.get(f"{sos}/{theirs['id']}", headers=headers).status_code == 404


def test_the_demo_hospital_is_only_there_for_testers(db, online, api_prefix, people) -> None:
    def near(who: str) -> list[tuple[str, bool]]:
        rows = online.get(
            f"{api_prefix}/emergency/hospitals/nearby", headers=people[who][1], params=HERE
        ).json()
        return [(row["name"], row["answers_here"]) for row in rows]

    assert near("demo citizen") == [("Demo Hospital", True), ("Real Hospital", False)]
    assert near("real citizen") == [("Real Hospital", True)]

    demo_id = people["demo doctor"][0].hospital_id
    sos = f"{api_prefix}/emergency/sos"
    refused = online.post(
        sos, headers=people["real citizen"][1], json={**CALL, "hospital_id": demo_id}
    )
    assert refused.status_code == 422

    # Even with a real account there it stays a hospital that does not exist.
    people["real doctor"][0].hospital_id = demo_id
    db.commit()
    assert near("real citizen") == [("Real Hospital", False)]
    call = online.post(sos, headers=people["real citizen"][1], json=CALL).json()
    assert call["hospital"] is None
    assert "1122" in call["events"][-1]["body"]


def test_a_tester_gets_an_answer_from_anywhere_in_the_country(
    db, online, api_prefix, people
) -> None:
    sos = f"{api_prefix}/emergency/sos"
    far = {**CALL, **KARACHI}
    demo = online.post(sos, headers=people["demo citizen"][1], json=far).json()
    assert demo["hospital"]["name"] == "Demo Hospital"
    real = online.post(sos, headers=people["real citizen"][1], json=far).json()
    assert real["hospital"] is None
    # Only the real administrator is called to the real one.
    assert _told(db, people["real admin"][0]) == 1
    assert _told(db, people["demo admin"][0]) == 0


def test_no_call_can_be_moved_across(db, online, api_prefix, people) -> None:
    sos = f"{api_prefix}/emergency/sos"
    for world, other in (("demo", "real"), ("real", "demo")):
        call = online.post(sos, headers=people[f"{world} citizen"][1], json=CALL).json()
        with pytest.raises(UnprocessableEntityError, match="demo"):
            sos_service.give_to(
                db,
                people[f"{world} admin"][0],
                call["id"],
                people[f"{other} doctor"][0].hospital_id,
            )
        db.rollback()


def test_the_demo_administrator_cannot_touch_real_people(online, api_prefix, people) -> None:
    citizen, _ = people["real citizen"]
    demo, real = people["demo admin"][1], people["real admin"][1]
    changes = [
        ("patch", f"/users/{citizen.id}", {"role": "admin"}),
        ("patch", f"/users/{citizen.id}/role", {"role": "admin"}),
        (
            "post",
            "/users/workers",
            {"full_name": "New One", "email": "n@city.gov.pk", "password": "long-enough",
             "hospital_id": people["real doctor"][0].hospital_id},
        ),
        ("post", "/departments", {"name": "Parks"}),
        ("post", "/bonus/award/previous-month", {}),
        ("post", "/emergency/alerts", {"kind": "flood", "area": "Lahore"}),
        ("patch", "/emergency/status", {"auto_alerts": False}),
        ("post", "/emergency/hospitals", {"name": "City Clinic", **HERE}),
    ]
    for method, path, body in changes:
        answer = getattr(online, method)(f"{api_prefix}{path}", headers=demo, json=body)
        assert answer.status_code == 403, path
        assert "demo administrator" in answer.json()["error"]["message"], path
    status = online.get(f"{api_prefix}/emergency/status", headers=demo).json()
    assert status["needs_own_password"] is True
    assert status["connected_hospitals"] == 1  # the demo one does not count
    made = online.post(f"{api_prefix}/departments", headers=real, json={"name": "Parks"})
    assert made.status_code == 201


def test_real_addresses_and_numbers_stay_hidden(online, api_prefix, people) -> None:
    def directory(who: str) -> dict[str, tuple[str, str | None]]:
        rows = online.get(f"{api_prefix}/users", headers=people[who][1]).json()["items"]
        return {row["full_name"]: (row["email"], row["phone"]) for row in rows}

    assert directory("demo admin")["real citizen"] == ("c***@city.gov.pk", None)
    assert directory("demo admin")["demo citizen"] == ("citizen@example.com", "0300 7654321")
    assert directory("real admin")["real citizen"] == ("citizen@city.gov.pk", "0300 7654321")
    one = online.get(
        f"{api_prefix}/users/{people['real citizen'][0].id}", headers=people["demo admin"][1]
    ).json()
    assert (one["email"], one["phone"]) == ("c***@city.gov.pk", None)


def test_a_report_shows_the_address_only_to_those_who_need_it(online, api_prefix, people) -> None:
    sent = online.post(f"{api_prefix}/reports", headers=people["real citizen"][1], json=REPORT)
    path = f"{api_prefix}/reports/{sent.json()['id']}"
    seen = {
        who: online.get(path, headers=people[who][1]).json()["citizen_email"]
        for who in ("real citizen", "real admin", "demo admin", "demo citizen")
    }
    assert seen == {
        "real citizen": "citizen@city.gov.pk",
        "real admin": "citizen@city.gov.pk",
        "demo admin": None,
        "demo citizen": None,
    }
    assert online.delete(path, headers=people["demo admin"][1]).status_code == 403
    assert online.delete(path, headers=people["real admin"][1]).status_code == 200


def test_nobody_can_lock_the_others_out_of_a_demo_account(online, api_prefix, people) -> None:
    from app.tests.conftest import SEED_PASSWORD

    change = {"current_password": SEED_PASSWORD, "new_password": "only-mine-now"}
    for who, code in (("demo citizen", 403), ("demo admin", 403), ("real citizen", 200)):
        headers = people[who][1]
        named = online.patch(
            f"{api_prefix}/auth/me", headers=headers, json={"full_name": "Somebody Else"}
        )
        assert (who, named.status_code) == (who, code)
        answer = online.post(f"{api_prefix}/auth/change-password", headers=headers, json=change)
        assert (who, answer.status_code) == (who, code)


def test_only_demo_accounts_get_the_new_demo_password(make_user, db) -> None:
    old, new = "Password123!", demo_access.DEMO_PASSWORD
    before = {
        "citizen@example.com": old,
        "changed@example.com": "their-own-password",
        "real@city.gov.pk": old,
        "odd@notexample.com": old,
    }
    for email, password in before.items():
        make_user(email=email, password=password)
    change = import_module("app.migrations.versions.20270102_0011_0011_new_demo_password")

    def run(step) -> dict[str, str]:
        with get_engine().begin() as connection:
            with Operations.context(MigrationContext.configure(connection)):
                step()
        db.expire_all()
        known = (old, new, "their-own-password")
        return {
            user.email: next(p for p in known if verify_password(p, user.password_hash))
            for user in db.scalars(select(User))
        }

    assert run(change.upgrade) == {**before, "citizen@example.com": new}
    assert run(change.upgrade) == {**before, "citizen@example.com": new}
    assert run(change.downgrade) == before


def test_the_demo_buttons_of_the_website_use_the_same_password() -> None:
    code = (PROJECT_DIR / "src/lib/demo-accounts.ts").read_text(encoding="utf-8")
    assert f"DEMO_PASSWORD = '{demo_access.DEMO_PASSWORD}'" in code


def test_on_a_computer_of_ones_own_the_demo_administrator_can_do_everything(
    client, api_prefix, people
) -> None:
    demo = people["demo admin"][1]
    made = client.post(f"{api_prefix}/departments", headers=demo, json={"name": "Parks"})
    assert made.status_code == 201
    rows = client.get(f"{api_prefix}/users", headers=demo).json()["items"]
    assert "citizen@city.gov.pk" in [row["email"] for row in rows]
