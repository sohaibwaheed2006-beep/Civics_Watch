"""Calls for help: who gets them, who answers, and what happens if nobody does."""

from __future__ import annotations

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.enums import SosUrgency, UserRole
from app.db.base import utcnow
from app.models.emergency import Hospital, SosRequest
from app.models.notification import Notification
from app.services.emergency import emergency_ai, sos_service

HERE = {"latitude": 31.5204, "longitude": 74.3587}
CALL = {"need": "injured", "people_count": 2, "phone": "0300 1234567", **HERE}


@pytest.fixture
def make_hospital(db):
    def _make(name: str, *, km: float = 1, phone: str | None = None) -> Hospital:
        """``km`` north of the caller."""
        hospital = Hospital(
            name=name,
            phone=phone,
            latitude=HERE["latitude"] + km / 111.2,
            longitude=HERE["longitude"],
        )
        db.add(hospital)
        db.commit()
        return hospital

    return _make


@pytest.fixture
def make_doctor(db, make_user, login):
    """A hospital account; returns it with its sign-in header."""

    def _make(hospital: Hospital, name: str):
        email = f"{name.lower()}@example.com"
        doctor = make_user(email=email, role=UserRole.WORKER, full_name=name)
        doctor.hospital_id = hospital.id
        db.commit()
        return doctor, login(email)

    return _make


@pytest.fixture
def sos(client, api_prefix):
    """Short form of a request to ``/emergency/sos``."""

    def _sos(method: str, path: str, headers, **more):
        return getattr(client, method)(
            f"{api_prefix}/emergency/sos{path}", headers=headers, **more
        )

    return _sos


def _titles(db, user_id: int) -> list[str]:
    return list(
        db.scalars(
            select(Notification.title)
            .where(Notification.user_id == user_id)
            .order_by(Notification.id)
        )
    )


def _age(db, call_id: int, minutes: int) -> None:
    db.get(SosRequest, call_id).given_at = utcnow() - timedelta(minutes=minutes)
    db.commit()


def test_a_call_goes_to_the_nearest_hospital_that_answers(
    db, sos, auth_headers, make_hospital, make_doctor
) -> None:
    make_hospital("Closest, but not in CivicWatch", km=0.5)
    near, far = make_hospital("Near", km=3), make_hospital("Far", km=12)
    doctor, doctor_headers = make_doctor(near, "Kamran")
    other, other_headers = make_doctor(far, "Faisal")

    answer = sos("post", "", auth_headers, json=CALL)

    assert answer.status_code == 201, answer.text
    call = answer.json()
    assert call["hospital"]["name"] == "Near"
    assert call["hospital"]["distance_km"] == pytest.approx(3, abs=0.1)
    assert call["status"] == "sent" and call["urgency"] == "high"
    assert call["passes_on_at"]
    assert [e["kind"] for e in call["events"]] == ["sent", "given"]
    assert _titles(db, doctor.id) == ["SOS: 2 people injured"]
    assert _titles(db, other.id) == []
    # The hospital sees it, the other one does not.
    assert sos("get", "", doctor_headers).json()["items"][0]["phone"] == "0300 1234567"
    assert sos("get", "", other_headers).json()["items"] == []
    assert sos("get", f"/{call['id']}", other_headers).status_code == 404


def test_the_whole_road_of_a_call(
    db, client, api_prefix, sos, auth_headers, make_hospital, make_doctor
) -> None:
    _, doctor = make_doctor(make_hospital("Near"), "Kamran")
    call_id = sos("post", "", auth_headers, json=CALL).json()["id"]
    now = client.get(f"{api_prefix}/emergency/now", headers=doctor).json()
    assert now["open_calls"] == 1 and now["my_sos"] is None

    accepted = sos("post", f"/{call_id}/accept", doctor).json()
    assert (accepted["status"], accepted["worker_name"]) == ("accepted", "Kamran")
    assert sos("post", f"/{call_id}/accept", doctor).status_code == 409

    sos("post", f"/{call_id}/messages", auth_headers, json={"body": "We are on the roof."})
    sos("post", f"/{call_id}/messages", doctor, json={"body": "An ambulance is coming."})
    mine = client.get(f"{api_prefix}/emergency/now", headers=auth_headers).json()["my_sos"]
    assert [(e["by"], e["body"]) for e in mine["events"][-2:]] == [
        ("citizen", "We are on the roof."),
        ("hospital", "An ambulance is coming."),
    ]

    done = sos("post", f"/{call_id}/complete", doctor, json={"note": "Brought to the ward."})
    assert done.json()["status"] == "completed"
    assert sos("post", f"/{call_id}/messages", doctor, json={"body": "Hello"}).status_code == 409
    assert client.get(f"{api_prefix}/emergency/now", headers=auth_headers).json()["my_sos"] is None
    history = sos("get", "?is_open=false", auth_headers).json()["items"]
    assert history[0]["events"][-1]["body"] == "Brought to the ward."
    # And the citizen can call again.
    assert sos("post", "", auth_headers, json=CALL).status_code == 201


def test_an_unanswered_call_moves_on_and_then_says_so(
    db, sos, auth_headers, admin_headers, make_hospital, make_doctor
) -> None:
    make_doctor(make_hospital("Near", km=2), "Kamran")
    far_doctor, _ = make_doctor(make_hospital("Far", km=9), "Faisal")
    call_id = sos("post", "", auth_headers, json=CALL).json()["id"]
    settings = get_settings()

    assert sos_service.pass_on_unanswered(db, settings) == 0  # still time
    _age(db, call_id, 6)
    assert sos_service.pass_on_unanswered(db, settings) == 1
    call = sos("get", f"/{call_id}", auth_headers).json()
    assert call["hospital"]["name"] == "Far"
    assert _titles(db, far_doctor.id) == ["SOS: 2 people injured"]

    _age(db, call_id, 6)
    assert sos_service.pass_on_unanswered(db, settings) == 0  # nobody left
    call = sos("get", f"/{call_id}", auth_headers).json()
    assert call["escalated_at"] and call["passes_on_at"] is None
    assert "1122" in call["events"][-1]["body"]
    assert call["hospital"]["name"] == "Far"  # can still answer
    events = len(call["events"])
    sos_service.pass_on_unanswered(db, settings)
    assert len(sos("get", f"/{call_id}", auth_headers).json()["events"]) == events


def test_no_connected_hospital_means_1122(
    db, sos, auth_headers, admin_headers, make_hospital, make_doctor
) -> None:
    hospital = make_hospital("Alone")
    make_doctor(make_hospital("Karachi", km=-900), "Asif")
    call = sos("post", "", auth_headers, json=CALL).json()
    assert call["hospital"] is None and call["escalated_at"]
    assert "1122" in call["events"][-1]["body"]
    assert sos("get", "", admin_headers).json()["meta"]["total_items"] == 1

    # Somebody from a hospital nearby gets an account: it is theirs at once.
    make_doctor(hospital, "Kamran")
    assert sos_service.pass_on_unanswered(db, get_settings()) == 1
    assert sos("get", f"/{call['id']}", auth_headers).json()["hospital"]["name"] == "Alone"


def test_a_hospital_that_cannot_help_passes_it_on(
    sos, auth_headers, make_hospital, make_doctor
) -> None:
    _, near = make_doctor(make_hospital("Near", km=2), "Kamran")
    _, far = make_doctor(make_hospital("Far", km=9), "Faisal")
    call_id = sos("post", "", auth_headers, json=CALL).json()["id"]

    assert sos("post", f"/{call_id}/pass-on", auth_headers).status_code == 403
    passed = sos("post", f"/{call_id}/pass-on", near)
    assert passed.json()["message"] == "Far has the call now."
    assert sos("get", f"/{call_id}", near).status_code == 404

    sos("post", f"/{call_id}/accept", far)
    left = sos("post", f"/{call_id}/pass-on", far)
    assert left.json()["message"].startswith("No other hospital")
    call = sos("get", f"/{call_id}", auth_headers).json()
    assert call["status"] == "sent" and call["escalated_at"]


def test_a_busy_hospital_is_not_given_everything(
    sos, auth_headers, make_user, login, make_hospital, make_doctor
) -> None:
    make_doctor(make_hospital("Near", km=2), "Kamran")
    make_doctor(make_hospital("Next", km=5), "Faisal")
    make_user(email="second@example.com")
    first = sos("post", "", auth_headers, json=CALL).json()
    second = sos("post", "", login("second@example.com"), json=CALL).json()
    assert (first["hospital"]["name"], second["hospital"]["name"]) == ("Near", "Next")


def test_the_citizen_can_choose_a_hospital_that_answers(
    sos, auth_headers, make_hospital, make_doctor
) -> None:
    make_doctor(make_hospital("Near", km=2), "Kamran")
    chosen, silent = make_hospital("Chosen", km=20), make_hospital("Silent", km=1)
    make_doctor(chosen, "Faisal")

    refused = sos("post", "", auth_headers, json={**CALL, "hospital_id": silent.id})
    assert refused.status_code == 422
    answer = sos("post", "", auth_headers, json={**CALL, "hospital_id": chosen.id})
    assert answer.json()["hospital"]["name"] == "Chosen"


def test_one_open_call_per_person(sos, auth_headers, make_hospital, make_doctor) -> None:
    make_doctor(make_hospital("Near"), "Kamran")
    call_id = sos("post", "", auth_headers, json=CALL).json()["id"]
    assert sos("post", "", auth_headers, json=CALL).status_code == 409
    assert sos("post", f"/{call_id}/cancel", auth_headers).json()["status"] == "cancelled"
    for _ in range(4):
        again = sos("post", "", auth_headers, json=CALL)
        assert again.status_code == 201
        sos("post", f"/{again.json()['id']}/cancel", auth_headers)
    # Enough for an hour: a prank must not keep hospitals busy.
    assert sos("post", "", auth_headers, json=CALL).status_code == 409


def test_the_database_itself_refuses_a_second_open_call(db, registered_citizen) -> None:
    from sqlalchemy.exc import IntegrityError

    for _ in range(2):
        db.add(
            SosRequest(
                citizen_id=registered_citizen["id"],
                need="ill",
                phone="1122",
                urgency="normal",
                **HERE,
            )
        )
    with pytest.raises(IntegrityError):
        db.commit()


def test_only_citizens_call_and_only_hospitals_answer(
    sos, auth_headers, admin_headers, worker_headers, make_hospital, make_doctor
) -> None:
    make_doctor(make_hospital("Near"), "Kamran")
    for headers in (admin_headers, worker_headers):
        assert sos("post", "", headers, json=CALL).status_code == 403
    call_id = sos("post", "", auth_headers, json=CALL).json()["id"]
    assert sos("post", f"/{call_id}/accept", auth_headers).status_code == 403
    assert sos("post", f"/{call_id}/accept", admin_headers).status_code == 403
    # A road worker has nothing to do with it.
    assert sos("post", f"/{call_id}/accept", worker_headers).status_code == 404
    assert sos("get", "", worker_headers).json()["items"] == []


@pytest.mark.parametrize(
    "change", [{"phone": "call me"}, {"people_count": 0}, {"latitude": 95}, {"need": "bored"}]
)
def test_a_call_needs_sensible_values(sos, auth_headers, change) -> None:
    assert sos("post", "", auth_headers, json={**CALL, **change}).status_code == 422


def test_an_administrator_moves_a_call(
    db, sos, auth_headers, admin_headers, make_hospital, make_doctor
) -> None:
    make_doctor(make_hospital("Near", km=2), "Kamran")
    far, silent = make_hospital("Far", km=30), make_hospital("Silent")
    doctor, _ = make_doctor(far, "Faisal")
    call_id = sos("post", "", auth_headers, json=CALL).json()["id"]

    moved = sos("post", f"/{call_id}/assign", admin_headers, json={"hospital_id": far.id})
    assert moved.json()["hospital"]["name"] == "Far"
    assert moved.json()["events"][-1]["by"] == "admin"
    assert _titles(db, doctor.id) == ["SOS: 2 people injured"]
    silent_answer = sos(
        "post", f"/{call_id}/assign", admin_headers, json={"hospital_id": silent.id}
    )
    assert silent_answer.status_code == 422
    assert (
        sos("post", f"/{call_id}/assign", auth_headers, json={"hospital_id": far.id}).status_code
        == 403
    )


# ---------------------------------------------------------------------------
# How urgent
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("need", "people", "note", "urgency"),
    [
        ("ill", 1, "Fever since yesterday", "normal"),
        ("injured", 1, None, "high"),
        ("other", 6, None, "high"),
        ("trapped", 1, None, "critical"),
        ("ill", 1, "My father is unconscious", "critical"),
        ("injured", 1, "Bahut khoon nikal raha hai", "critical"),
    ],
)
def test_urgency_is_known_without_the_ai(need, people, note, urgency) -> None:
    assert emergency_ai.rate_call(need, people, note) == urgency


@pytest.mark.parametrize(
    ("ai", "result"), [("critical", "critical"), ("normal", "high")]
)
def test_the_ai_raises_the_urgency_but_never_lowers_it(
    db, sos, auth_headers, make_hospital, make_doctor, monkeypatch, ai, result
) -> None:
    make_doctor(make_hospital("Near"), "Kamran")
    asked = {}

    def judge(settings, **facts):
        asked.update(facts)
        return SosUrgency(ai), "Broken leg, one person"

    monkeypatch.setattr(emergency_ai, "judge_call", judge)
    call = sos("post", "", auth_headers, json={**CALL, "note": "Leg is broken"}).json()

    saved = sos("get", f"/{call['id']}", auth_headers).json()
    assert (saved["urgency"], saved["summary"]) == (result, "Broken leg, one person")
    # It learns what is wrong, not who or where.
    assert set(asked) == {"need", "people", "note"}


# ---------------------------------------------------------------------------
# Hospitals and their staff
# ---------------------------------------------------------------------------
def test_nearby_hospitals_are_sorted_and_show_who_answers(
    client, api_prefix, auth_headers, make_hospital, make_doctor
) -> None:
    make_hospital("B", km=5, phone="042 111 222")
    make_hospital("A", km=1)
    make_doctor(make_hospital("C", km=40), "Kamran")
    make_hospital("Other city", km=300)

    def near(limit: int):
        rows = client.get(
            f"{api_prefix}/emergency/hospitals/nearby",
            headers=auth_headers,
            params={**HERE, "limit": limit},
        ).json()
        return [(row["name"], row["answers_here"]) for row in rows]

    assert near(10) == [("A", False), ("B", False), ("C", True)]
    # One that answers is shown even when the list is short.
    assert near(2) == [("A", False), ("C", True)]


def test_an_administrator_keeps_the_hospital_list(
    client, api_prefix, admin_headers, make_hospital, make_doctor
) -> None:
    base = f"{api_prefix}/emergency/hospitals"
    make_hospital("Aziz Hospital")
    make_doctor(make_hospital("Zahid Hospital"), "Kamran")
    listed = client.get(base, headers=admin_headers).json()["items"]
    assert [(h["name"], h["staff_count"]) for h in listed] == [
        ("Zahid Hospital", 1),
        ("Aziz Hospital", 0),
    ]
    assert client.get(base, headers=admin_headers, params={"connected": True}).json()["meta"][
        "total_items"
    ] == 1

    new = client.post(
        base, headers=admin_headers, json={"name": "City Clinic", "phone": "042 555", **HERE}
    )
    assert new.status_code == 201
    edited = client.patch(
        f"{base}/{new.json()['id']}", headers=admin_headers, json={"phone": None, "city": "Lahore"}
    ).json()
    assert (edited["phone"], edited["city"]) == (None, "Lahore")
    found = client.get(base, headers=admin_headers, params={"search": "lahore"}).json()["items"]
    assert [h["name"] for h in found] == ["City Clinic"]


def test_hospital_staff_accounts(
    client, api_prefix, admin_headers, make_hospital, make_department, login
) -> None:
    hospital, department = make_hospital("Near"), make_department()
    person = {"full_name": "Kamran Yousaf", "email": "k@example.com", "password": "long-enough"}
    users = f"{api_prefix}/users"

    for wrong in ({}, {"hospital_id": hospital.id, "department_id": department.id}):
        answer = client.post(f"{users}/workers", headers=admin_headers, json=person | wrong)
        assert answer.status_code == 422
    missing = client.post(
        f"{users}/workers", headers=admin_headers, json=person | {"hospital_id": 9999}
    )
    assert missing.status_code == 404

    made = client.post(
        f"{users}/workers", headers=admin_headers, json=person | {"hospital_id": hospital.id}
    ).json()
    assert (made["hospital_name"], made["department_id"]) == ("Near", None)
    me = client.get(f"{api_prefix}/auth/me", headers=login("k@example.com", "long-enough")).json()
    assert me["hospital_name"] == "Near"

    # Moving somebody to a department takes them out of the hospital, and back.
    path = f"{users}/{made['id']}"
    moved = client.patch(path, headers=admin_headers, json={"department_id": department.id}).json()
    assert (moved["department_id"], moved["hospital_id"]) == (department.id, None)
    back = client.patch(path, headers=admin_headers, json={"hospital_id": hospital.id}).json()
    assert (back["department_id"], back["hospital_id"]) == (None, hospital.id)
    citizen = client.patch(path, headers=admin_headers, json={"role": "citizen"}).json()
    assert citizen["hospital_id"] is None


def test_a_doctor_is_not_sent_to_fix_a_road(
    client, api_prefix, auth_headers, admin_headers, make_hospital, make_doctor, make_department
) -> None:
    make_department(name="General Works")
    doctor, _ = make_doctor(make_hospital("Near"), "Kamran")
    report = client.post(
        f"{api_prefix}/reports",
        headers=auth_headers,
        json={
            "title": "Deep pothole on the road",
            "description": "A deep pothole in the middle of the main road near the school.",
            "category": "road_damage",
            **HERE,
        },
    ).json()
    answer = client.post(
        f"{api_prefix}/reports/{report['id']}/assign",
        headers=admin_headers,
        json={"worker_id": doctor.id},
    )
    assert answer.status_code == 422
    assert "hospital" in answer.json()["error"]["message"]
