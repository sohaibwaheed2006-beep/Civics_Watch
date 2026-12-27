"""What the dashboards and staff inboxes rely on.

Covers the list filters behind each dashboard count, the "most urgent first"
order, and who is told when something needs a person.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.core.enums import ReportPriority, ReportStatus, UserRole
from app.db.base import utcnow
from app.models.report import Report
from app.services.reports import spam_filter_service

BODY: dict[str, Any] = {
    "title": "Pothole outside the school gate",
    "description": "A deep pothole has formed right in front of the gate.",
    "category": "road_damage",
    "latitude": 31.5204,
    "longitude": 74.3587,
    "location_text": "Canal Road",
}


@pytest.fixture()
def make_report(client, api_prefix, auth_headers, db: Session):
    """Send a report through the API, then put it in the state a test needs."""

    def _make(title: str = BODY["title"], **state: Any) -> int:
        response = client.post(
            f"{api_prefix}/reports", json=dict(BODY, title=title), headers=auth_headers
        )
        assert response.status_code == 201, response.text
        report_id = response.json()["id"]
        if state:
            report = db.get(Report, report_id)
            for field, value in state.items():
                setattr(report, field, value)
            db.commit()
        return report_id

    return _make


def _ids(client, url: str, headers: dict[str, str]) -> list[int]:
    response = client.get(url, headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    items = body["items"] if isinstance(body, dict) else body
    return [item["id"] for item in items]


def _inbox(client, api_prefix: str, headers: dict[str, str]) -> list[dict[str, Any]]:
    response = client.get(f"{api_prefix}/notifications", headers=headers)
    assert response.status_code == 200
    return response.json()["items"]


class TestFilters:
    def test_several_statuses_at_once(
        self, client, api_prefix, admin_headers, make_report
    ) -> None:
        waiting = make_report("Waiting")
        again = make_report("Back again", status=ReportStatus.REOPENED)
        make_report("Done", status=ReportStatus.RESOLVED)

        query = "status=submitted&status=reopened"
        assert set(_ids(client, f"{api_prefix}/reports?{query}", admin_headers)) == {
            waiting,
            again,
        }
        assert set(
            _ids(client, f"{api_prefix}/reports/map?{query}", admin_headers)
        ) == {waiting, again}
        # One status still works the way it always has.
        assert _ids(
            client, f"{api_prefix}/reports?status=reopened", admin_headers
        ) == [again]

    def test_unassigned(
        self, client, api_prefix, admin_headers, make_report, make_user
    ) -> None:
        worker = make_user(email="w1@example.com", role=UserRole.WORKER)
        free = make_report("Nobody yet")
        make_report("Taken", assigned_worker_id=worker.id, status=ReportStatus.ASSIGNED)

        assert _ids(
            client, f"{api_prefix}/reports?unassigned=true", admin_headers
        ) == [free]

    def test_overdue_leaves_out_finished_reports(
        self, client, api_prefix, admin_headers, make_report
    ) -> None:
        past = utcnow() - timedelta(days=2)
        late = make_report("Late", deadline_at=past)
        make_report("Late but fixed", deadline_at=past, status=ReportStatus.RESOLVED)
        make_report("In time", deadline_at=utcnow() + timedelta(days=2))

        assert _ids(
            client, f"{api_prefix}/reports?overdue=true", admin_headers
        ) == [late]

    def test_search_finds_a_report_by_its_number(
        self, client, api_prefix, admin_headers, make_report
    ) -> None:
        wanted = make_report("Broken bench")
        make_report("Blocked drain")

        for text in (str(wanted), f"%23{wanted}"):
            url = f"{api_prefix}/reports?search={text}"
            assert _ids(client, url, admin_headers) == [wanted]
        # Far too long to be a report number; it must not reach the database.
        url = f"{api_prefix}/reports?search=99999999999999999999"
        assert _ids(client, url, admin_headers) == []


class TestUrgencyOrder:
    def test_late_then_soonest_then_finished(
        self, client, api_prefix, admin_headers, make_report
    ) -> None:
        now = utcnow()
        done = make_report(
            "Done", deadline_at=now - timedelta(days=9), status=ReportStatus.RESOLVED
        )
        no_deadline = make_report("No deadline", deadline_at=None)
        later = make_report("Later", deadline_at=now + timedelta(days=5))
        late = make_report("Late", deadline_at=now - timedelta(days=1))
        soon = make_report("Soon", deadline_at=now + timedelta(hours=3))

        assert _ids(
            client, f"{api_prefix}/reports?sort_by=urgency", admin_headers
        ) == [late, soon, later, no_deadline, done]

    def test_priority_settles_equal_deadlines(
        self, client, api_prefix, admin_headers, make_report
    ) -> None:
        when = utcnow() + timedelta(days=1)
        low = make_report("Low", deadline_at=when, priority=ReportPriority.LOW)
        urgent = make_report("Urgent", deadline_at=when, priority=ReportPriority.URGENT)

        assert _ids(
            client, f"{api_prefix}/reports?sort_by=urgency", admin_headers
        ) == [urgent, low]


class TestWhoIsTold:
    @pytest.fixture()
    def second_admin(self, make_user, login) -> dict[str, str]:
        user = make_user(email="second.admin@example.com", role=UserRole.ADMIN)
        return login(user.email)

    def test_every_admin_hears_about_an_urgent_report(
        self, client, api_prefix, auth_headers, admin_headers, second_admin
    ) -> None:
        response = client.post(
            f"{api_prefix}/reports",
            json=dict(
                BODY,
                title="Live wire hanging over the road, danger",
                description="An exposed live wire is sparking. Emergency, dangerous.",
                category="streetlight",
            ),
            headers=auth_headers,
        )
        assert response.status_code == 201, response.text
        assert response.json()["priority"] == ReportPriority.URGENT.value

        for headers in (admin_headers, second_admin):
            titles = [n["title"] for n in _inbox(client, api_prefix, headers)]
            assert titles == ["Urgent report needs a worker"]

    def test_an_everyday_report_does_not_fill_admin_inboxes(
        self, client, api_prefix, admin_headers, make_report
    ) -> None:
        make_report("Faded lane marking on a side street")
        assert _inbox(client, api_prefix, admin_headers) == []

    def test_reopening_tells_the_worker_and_every_admin(
        self,
        client,
        api_prefix,
        auth_headers,
        admin_headers,
        second_admin,
        make_report,
        make_user,
        login,
    ) -> None:
        worker = make_user(email="w2@example.com", role=UserRole.WORKER)
        report_id = make_report(
            "Still broken", status=ReportStatus.RESOLVED, assigned_worker_id=worker.id
        )
        response = client.post(
            f"{api_prefix}/reports/{report_id}/status",
            json={"status": "reopened", "note": "It came back after the rain."},
            headers=auth_headers,
        )
        assert response.status_code == 200, response.text

        for headers in (login(worker.email), admin_headers, second_admin):
            newest = _inbox(client, api_prefix, headers)[0]
            assert newest["title"] == "Report reopened"
            assert newest["report_id"] == report_id
            assert "Still broken" in newest["message"]

    def test_the_citizen_is_told_who_is_coming(
        self, client, api_prefix, auth_headers, admin_headers, make_report, make_user
    ) -> None:
        worker = make_user(
            email="w3@example.com", role=UserRole.WORKER, full_name="Bilal Ahmed"
        )
        report_id = make_report("Broken bench")
        response = client.post(
            f"{api_prefix}/reports/{report_id}/assign",
            json={"worker_id": worker.id},
            headers=admin_headers,
        )
        assert response.status_code in (200, 201), response.text
        message = _inbox(client, api_prefix, auth_headers)[0]["message"]
        assert "Bilal Ahmed" in message
        assert "Broken bench" in message


class TestAutomaticCheck:
    def test_reason_is_for_staff_only(
        self, client, api_prefix, auth_headers, admin_headers, monkeypatch
    ) -> None:
        verdict = spam_filter_service.SpamVerdict(
            score=0.99, is_spam=True, is_flagged=False, reason="Junk.", source="gemini"
        )
        monkeypatch.setattr(spam_filter_service, "assess_text", lambda *_: verdict)
        response = client.post(f"{api_prefix}/reports", json=BODY, headers=auth_headers)
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["status"] == ReportStatus.REJECTED.value
        assert body["spam_reason"] is None
        assert body["spam_flagged"] is False

        url = f"{api_prefix}/reports/{body['id']}"
        assert client.get(url, headers=admin_headers).json()["spam_reason"] == "Junk."

        history = client.get(f"{url}/history", headers=auth_headers).json()
        told = " ".join(
            [history[0]["note"], _inbox(client, api_prefix, auth_headers)[0]["message"]]
        ).lower()
        for word in ("spam", "junk", "abuse"):
            assert word not in told

        titles = [n["title"] for n in _inbox(client, api_prefix, admin_headers)]
        assert titles == ["A report was closed automatically"]
