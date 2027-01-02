"""Alerts: what the official sources say, who decides, and who is told."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.enums import AlertSource, EmergencyKind, UserRole
from app.db.base import utcnow
from app.models.emergency import EmergencyAlert, Hospital
from app.models.notification import Notification
from app.services.accounts.demo_access import DEMO_PASSWORD
from app.services.emergency import (
    emergency_ai,
    emergency_feeds,
    emergency_guide,
    emergency_service,
    emergency_watch,
)
from app.services.messages import emergency_email
from app.services.emergency.emergency_feeds import Event

NOW = datetime(2026, 8, 18, 6, 0, tzinfo=timezone.utc)


# ---------------------------------------------------------------------------
# Earthquakes
# ---------------------------------------------------------------------------
def _quake(magnitude: float, latitude: float, longitude: float, *, depth: float = 10, minutes: int = 12, **more):
    at = NOW - timedelta(minutes=minutes)
    return {
        "id": more.pop("id", "us7000test"),
        "properties": {
            "mag": magnitude,
            "time": int(at.timestamp() * 1000),
            "type": "earthquake",
            "status": "automatic",
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
        }
        | more,
        "geometry": {"coordinates": [longitude, latitude, depth]},
    }


def _read(*features) -> list[Event]:
    return emergency_feeds.read_quakes({"features": list(features)}, now=NOW)


def test_a_strong_earthquake_near_a_town_is_an_event() -> None:
    # Khuzdar, October 2026.
    (event,) = _read(_quake(5.7, 27.75, 66.65))

    assert event.kind == EmergencyKind.EARTHQUAKE
    assert event.area
    assert event.magnitude == 5.7
    assert "magnitude 5.7" in event.facts
    assert event.expires_at - event.issued_at == timedelta(hours=24)


@pytest.mark.parametrize(
    "feature",
    [
        _quake(4.8, 31.52, 74.36),  # too weak
        _quake(6.0, -26.2, -70.8),  # Chile
        _quake(5.1, 36.5, 70.9, depth=210),  # deep under the Hindu Kush
        _quake(6.5, 31.52, 74.36, minutes=60 * 5),  # old news
        _quake(5.9, 31.52, 74.36, type="quarry blast"),
        _quake(None, 31.52, 74.36),
    ],
)
def test_other_earthquakes_are_ignored(feature) -> None:
    assert _read(feature) == []


def test_shaking_falls_with_distance_and_grows_with_strength() -> None:
    near, far = (emergency_feeds.expected_shaking(6, km) for km in (15, 150))
    assert near > far
    assert emergency_feeds.expected_shaking(7, 15) > near
    assert 6 < near < 8  # "damage slight" to "considerable"


# ---------------------------------------------------------------------------
# Flood warnings
# ---------------------------------------------------------------------------
def _bulletin(
    *,
    status: str = "Actual",
    severity: str = "Severe",
    headline: str = "Urban flood in upper parts of the country.",
    event: str = "Urban Flood in N/NE Punjab",
    description: str = "Heavy rain may cause urban flooding in Lahore.",
    area: str = "North of the country",
    expires: str = "2026-08-20T23:00:00+05:00",
    identifier: str = "urn:oid:1",
    sent: str = "2026-08-18T09:56:58+05:00",
) -> bytes:
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
  <cap:identifier>{identifier}</cap:identifier>
  <cap:sent>{sent}</cap:sent>
  <cap:status>{status}</cap:status>
  <cap:msgType>Alert</cap:msgType>
  <cap:info>
    <cap:event>{event}</cap:event>
    <cap:severity>{severity}</cap:severity>
    <cap:onset>2026-08-18T12:00:00+05:00</cap:onset>
    <cap:expires>{expires}</cap:expires>
    <cap:headline>{headline}</cap:headline>
    <cap:description>{description}</cap:description>
    <cap:area><cap:areaDesc>{area}</cap:areaDesc></cap:area>
  </cap:info>
</cap:alert>""".encode()


def _warning(**fields) -> Event | None:
    return emergency_feeds.read_pmd_warning(_bulletin(**fields), url="https://x", now=NOW)


def test_a_severe_flood_warning_is_an_event() -> None:
    event = _warning()

    assert event is not None
    assert event.area == "North of Pakistan"
    assert event.held_because is None and not event.unclear
    assert "18 August 2026 until 20 August 2026" in event.facts


def test_a_warning_marked_as_a_test_waits_for_a_person() -> None:
    event = _warning(status="Test")
    assert event is not None and event.held_because


def test_a_bulletin_that_only_mentions_floods_is_unclear() -> None:
    event = _warning(headline="Rain in upper parts", event="Weather update")
    assert event is not None and event.unclear


@pytest.mark.parametrize(
    ("headline", "kind"),
    [
        ("Torrential Rains and Riverine flood in Chenab", EmergencyKind.FLOOD),
        ("GLOF expected in Gilgit-Baltistan", EmergencyKind.FLOOD),
        ("Rain thundershowers with Heavy falls (snow over the hills)", EmergencyKind.STORM),
        ("Heavy rain/snowfall in Murree and Galliyat", EmergencyKind.SNOW),
        ("Heatwave conditions over the country", EmergencyKind.HEATWAVE),
        ("Cyclonic storm in the Arabian Sea", EmergencyKind.CYCLONE),
        ("Landslides expected on the Karakoram Highway", EmergencyKind.LANDSLIDE),
        ("Tsunami warning for the Makran coast", EmergencyKind.TSUNAMI),
    ],
)
def test_the_title_says_which_disaster_it_is(headline, kind) -> None:
    event = _warning(headline=headline, event="Press Release", description="Take care.")
    assert event is not None and event.kind == kind and not event.unclear


def test_a_moderate_warning_goes_to_the_ai_unless_it_is_everyday_weather() -> None:
    fields = {"severity": "Moderate", "event": "Press Release", "description": "Take care."}
    heat = _warning(headline="Heatwave conditions from 8th to 12th June", **fields)
    assert heat is not None and heat.kind == EmergencyKind.HEATWAVE and heat.unclear
    for everyday in ("Rain-wind/thunderstorm predicted", "Rain/snowfall predicted"):
        assert _warning(headline=everyday, **fields) is None


def test_area_names_are_readable() -> None:
    assert _warning(area="Whole country").area == "All of Pakistan"
    assert _warning(area="Northern parts of khyber pakhtunkhwa").area == (
        "Northern parts of Khyber Pakhtunkhwa"
    )


@pytest.mark.parametrize(
    "fields",
    [
        {"severity": "Minor"},
        {"headline": "Test GLOF Alert Flash flood"},
        {"headline": "Rain", "event": "Weather", "description": "Light rain and wind."},
        {"expires": "2026-08-18T10:00:00+05:00"},
        {"status": "Draft"},
    ],
)
def test_other_bulletins_are_ignored(fields) -> None:
    assert _warning(**fields) is None


def test_a_file_with_a_document_type_is_refused() -> None:
    bomb = b'<!DOCTYPE a [<!ENTITY b "c">]>' + _bulletin()
    with pytest.raises(ValueError):
        emergency_feeds.read_pmd_warning(bomb, url="https://x", now=NOW)


def test_the_weather_feed_only_follows_its_own_links(monkeypatch) -> None:
    feed = b"""<rss><channel>
      <item><link>https://cap-sources.s3.amazonaws.com/pk-pmd-en/a.xml</link></item>
      <item><link>http://169.254.169.254/secrets</link></item>
      <item><link>https://elsewhere.example/b.xml</link></item>
      <item><link>https://cap-sources.s3.amazonaws.com/pk-pmd-en/broken.xml</link></item>
    </channel></rss>"""
    asked = []

    def get(url, params=None):
        asked.append(url)
        if url.endswith("rss.xml"):
            return feed
        return b"<not xml" if url.endswith("broken.xml") else _bulletin()

    monkeypatch.setattr(emergency_feeds, "_get", get)
    emergency_feeds._pmd_files.clear()

    assert len(emergency_feeds.fetch_pmd_warnings(NOW)) == 1
    assert [url.rsplit("/", 1)[1] for url in asked] == ["rss.xml", "a.xml", "broken.xml"]


def _gdacs(**fields):
    return {
        "features": [
            {
                "geometry": {"coordinates": [71.48, 34.0]},
                "properties": {
                    "eventtype": "FL",
                    "eventid": 1103435,
                    "alertlevel": "Orange",
                    "iscurrent": "true",
                    "iso3": "PAK",
                    "fromdate": "2026-08-14T01:00:00",
                    "url": {"report": "https://www.gdacs.org/report.aspx"},
                    "affectedcountries": [{"iso3": "PAK"}],
                }
                | fields,
            }
        ]
    }


def test_gdacs_disasters() -> None:
    (event,) = emergency_feeds.read_gdacs(_gdacs(), now=NOW)
    assert event.source_id == "gdacs:FL1103435"
    assert event.area.startswith("Around ")
    assert "14 August 2026" in event.facts

    for other in (
        {"iscurrent": "false"},
        {"alertlevel": "Green"},
        {"iso3": "IND", "affectedcountries": [{"iso3": "IND"}]},
        {"eventtype": "EQ"},  # USGS is faster and says more
    ):
        assert emergency_feeds.read_gdacs(_gdacs(**other), now=NOW) == []

    (cyclone,) = emergency_feeds.read_gdacs(_gdacs(eventtype="TC"), now=NOW)
    assert (cyclone.kind, cyclone.area) == (EmergencyKind.CYCLONE, "Coast of Pakistan")
    (fire,) = emergency_feeds.read_gdacs(_gdacs(eventtype="WF"), now=NOW)
    assert fire.kind == EmergencyKind.WILDFIRE and "forest fire" in fire.facts


# ---------------------------------------------------------------------------
# From an event to an alert
# ---------------------------------------------------------------------------
def _event(**fields) -> Event:
    now = utcnow()
    values = {
        "kind": EmergencyKind.FLOOD,
        "source": AlertSource.PMD,
        "source_id": "pmd:1",
        "area": "Punjab",
        "facts": "The Pakistan Meteorological Department warns: Flood in Punjab.",
        "url": "https://weather.example/1",
        "issued_at": now - timedelta(minutes=5),
        "expires_at": now + timedelta(days=2),
    }
    return Event(**(values | fields))


def _handle(db, **fields) -> EmergencyAlert | None:
    return emergency_service.handle_event(db, get_settings(), _event(**fields))


def _notices(db, user) -> list[str]:
    return list(
        db.scalars(
            select(Notification.title)
            .where(Notification.user_id == user.id)
            .order_by(Notification.id)
        )
    )


def test_an_event_tells_everybody_without_a_person(db, make_user) -> None:
    citizen = make_user(email="c@example.com")
    admin = make_user(email="a@example.com", role=UserRole.ADMIN)
    gone = make_user(email="gone@example.com", is_active=False)

    alert = _handle(db)

    assert alert is not None and alert.announced_at and not alert.held_because
    assert alert.title == "Flood warning: Punjab"
    assert _notices(db, citizen) == _notices(db, admin) == ["Flood warning: Punjab"]
    assert _notices(db, gone) == []
    assert [a.id for a in emergency_service.active_alerts(db)] == [alert.id]


def test_the_notice_has_every_precaution_and_number(db, make_user) -> None:
    citizen = make_user(email="c@example.com")
    alert = _handle(db, kind=EmergencyKind.HEATWAVE, area="Sindh")

    notice = db.scalar(select(Notification.message).where(Notification.user_id == citizen.id))
    assert alert.title == "Heatwave warning: Sindh"
    # The website folds away what comes after the first empty line.
    assert notice.split("\n\n")[0] == alert.message
    for line in emergency_guide.GUIDES[EmergencyKind.HEATWAVE].precautions:
        assert line in notice
    for number in ("1122", "115", "15"):
        assert f"\u2022 {number}: " in notice


def test_the_same_event_is_announced_once(db, make_user) -> None:
    citizen = make_user(email="c@example.com")
    assert _handle(db)
    assert _handle(db) is None
    assert len(_notices(db, citizen)) == 1


def test_a_newer_bulletin_extends_the_alert_silently(db, make_user) -> None:
    citizen = make_user(email="c@example.com")
    alert = _handle(db)
    later = utcnow() + timedelta(days=5)

    assert _handle(db, source_id="pmd:2", expires_at=later) is None

    db.refresh(alert)
    assert emergency_service.as_utc(alert.expires_at) == later
    assert len(_notices(db, citizen)) == 1
    # Another area is another flood.
    assert _handle(db, source_id="pmd:3", area="Sindh")


def test_an_ended_alert_does_not_come_back_from_the_same_bulletins(db) -> None:
    alert = _handle(db)
    emergency_service.end_alert(db, alert)

    assert _handle(db) is None
    assert _handle(db, source_id="pmd:2") is None  # older than the end
    assert _handle(db, source_id="pmd:3", issued_at=utcnow() + timedelta(minutes=1))


def test_aftershocks_stay_quiet_but_a_stronger_quake_does_not(db) -> None:
    def quake(source_id: str, magnitude: float, latitude: float = 27.8):
        return _handle(
            db,
            kind=EmergencyKind.EARTHQUAKE,
            source=AlertSource.USGS,
            source_id=source_id,
            area="Khuzdar",
            magnitude=magnitude,
            latitude=latitude,
            longitude=66.6,
        )

    first = quake("usgs:1", 5.7)
    assert first.title == "Earthquake near Khuzdar (magnitude 5.7)"
    assert quake("usgs:2", 5.9) is None
    assert quake("usgs:3", 5.9, latitude=34.0)  # far away
    assert quake("usgs:4", 6.4)
    db.refresh(first)
    assert first.ended_at is not None


def test_switched_off_means_an_administrator_decides(
    db, client, api_prefix, admin_headers, make_user
) -> None:
    citizen = make_user(email="c@example.com")
    client.patch(
        f"{api_prefix}/emergency/status", headers=admin_headers, json={"auto_alerts": False}
    )

    alert = _handle(db)

    assert alert.held_because == "Automatic alerts are switched off."
    assert _notices(db, citizen) == []
    status = client.get(f"{api_prefix}/emergency/status", headers=admin_headers).json()
    assert [a["id"] for a in status["waiting"]] == [alert.id]
    now = client.get(f"{api_prefix}/emergency/now", headers=admin_headers).json()
    assert now["alerts"] == [] and now["waiting_alerts"] == 1

    sent = client.post(
        f"{api_prefix}/emergency/alerts/{alert.id}/send", headers=admin_headers
    )
    assert sent.status_code == 200
    assert _notices(db, citizen) == ["Flood warning: Punjab"]
    again = client.post(
        f"{api_prefix}/emergency/alerts/{alert.id}/send", headers=admin_headers
    )
    assert again.status_code == 409


def test_a_clear_warning_replaces_one_that_waits(db) -> None:
    waiting = _handle(db, held_because="The weather office marked this warning as a test.")
    assert waiting.announced_at is None
    clear = _handle(db, source_id="pmd:2")
    assert clear is not None and clear.announced_at
    db.refresh(waiting)
    assert waiting.ended_at is not None


def test_a_faulty_source_cannot_flood_everybody_with_alerts(db) -> None:
    alerts = [_handle(db, source_id=f"pmd:{i}", area=f"Area {i}") for i in range(4)]
    assert [bool(a.announced_at) for a in alerts] == [True, True, True, False]
    # The other sources can still warn.
    quake = _handle(
        db,
        kind=EmergencyKind.EARTHQUAKE,
        source=AlertSource.USGS,
        source_id="usgs:1",
        magnitude=6.4,
        latitude=27.8,
        longitude=66.6,
    )
    assert quake.announced_at


def test_an_unclear_bulletin_goes_out_only_if_the_ai_says_so(db, monkeypatch) -> None:
    held = _handle(db, unclear=True)
    assert held.announced_at is None
    monkeypatch.setattr(
        emergency_ai, "main_danger", lambda settings, event: EmergencyKind.STORM
    )
    storm = _handle(db, source_id="pmd:2", area="Sindh", unclear=True)
    assert storm.announced_at and storm.title == "Storm warning: Sindh"
    # The next bulletin about it is unclear in the same way, and already covered.
    assert _handle(db, source_id="pmd:3", area="Sindh", unclear=True) is None


@pytest.mark.parametrize(
    ("answers", "danger"),
    [
        ([{"danger": "heatwave"}], EmergencyKind.HEATWAVE),
        ([{"danger": "none"}], None),
        ([{"danger": "earthquake"}, {"danger": "flood"}], EmergencyKind.FLOOD),
        ([], None),
    ],
)
def test_the_ai_names_the_main_danger(monkeypatch, answers, danger) -> None:
    monkeypatch.setattr(emergency_ai, "_answers", lambda *a: iter(answers))
    assert emergency_ai.main_danger(get_settings(), _event()) == danger


def test_the_guide_covers_every_disaster_and_fits_the_email() -> None:
    import json

    content = json.loads(
        (emergency_feeds.PROJECT_DIR / "shared" / "emergency-guide.json").read_text("utf-8")
    )
    assert list(content["kinds"]) == [kind.value for kind in EmergencyKind]
    for guide in emergency_guide.GUIDES.values():
        assert 5 <= len(guide.precautions) <= 6
        assert all(len(line) <= 200 for line in guide.precautions)
    assert [entry.number for entry in emergency_guide.NUMBERS] == ["1122", "115", "15"]


# ---------------------------------------------------------------------------
# The AI writes, and is checked
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("answer", "used"),
    [
        ("A flood is expected in Punjab until 20 August. Move to higher ground now.", True),
        ("A flood is expected in Punjab. 300 people have died. Move away from rivers.", False),
        ("A flood is expected in Punjab. Read more at https://evil.example/now today.", False),
        ("Flood.", False),
        (None, False),
    ],
)
def test_the_ai_may_only_repeat_the_facts(monkeypatch, answer, used) -> None:
    event = _event(facts="Flood in Punjab until 20 August 2026.")
    monkeypatch.setattr(emergency_ai, "_answers", lambda *a: iter([{"message": answer}]))

    message, by_ai = emergency_ai.write_message(get_settings(), event)

    assert by_ai is used
    assert (message == answer) is used
    assert "Punjab" in message


def test_the_backup_ai_is_asked_when_the_first_fails(monkeypatch) -> None:
    settings = get_settings().model_copy(update={"GEMINI_API_KEY": "x", "GROQ_API_KEY": "y"})

    def broken(*args):
        raise httpx.ConnectError("down")

    good = {"message": "A flood is expected in Punjab. Move to higher ground now."}
    monkeypatch.setattr(emergency_ai, "_ask_gemini", broken)
    monkeypatch.setattr(emergency_ai, "_ask_groq", lambda *args: good)

    assert emergency_ai.write_message(settings, _event()) == (good["message"], True)


# ---------------------------------------------------------------------------
# Emails
# ---------------------------------------------------------------------------
class _Website:
    """Stands in for the website's email function."""

    def __init__(self, monkeypatch) -> None:
        self.to: list[str] = []
        self.answer = None
        monkeypatch.setattr(httpx, "post", self._post)

    def _post(self, url, *, headers, json, timeout):
        assert url == "https://civic.test/api/emergency-alert-email"
        assert headers["Authorization"] == "Bearer s3cret"
        self.body = json
        if self.answer is not None:
            answer = self.answer(json["to"])
        else:
            answer = {"handled": len(json["to"]), "failed": 0, "limit": False}
        if isinstance(answer, int):
            return httpx.Response(answer, request=httpx.Request("POST", url))
        self.to += json["to"][: answer["handled"]]
        return httpx.Response(200, json=answer, request=httpx.Request("POST", url))


@pytest.fixture
def mail_settings():
    return get_settings().model_copy(
        update={
            "EMAIL_ENABLED": True,
            "PASSWORD_RESET_EMAIL_SECRET": "s3cret",
            "FRONTEND_BASE_URL": "https://civic.test",
        }
    )


def _drain(db, settings) -> None:
    while emergency_email.send_next_batch(db, settings):
        pass


def test_every_account_gets_the_email_once(db, make_user, monkeypatch, mail_settings) -> None:
    monkeypatch.setattr(emergency_email, "BATCH_SIZE", 3)
    website = _Website(monkeypatch)
    people = [make_user(email=f"p{i}@mail.pk").email for i in range(7)]
    make_user(email="demo@example.com")  # an address that exists nowhere
    make_user(email="gone@mail.pk", is_active=False)

    alert = emergency_service.handle_event(db, mail_settings, _event())
    assert (alert.email_status, alert.email_total) == ("sending", 7)
    _drain(db, mail_settings)

    assert website.to == people
    assert website.body["title"] == "Flood warning: Punjab"
    source = website.body["source"]
    assert source.startswith("Reported by the Pakistan Meteorological Department. Since ")
    assert source.endswith("(Pakistan time).") and len(source) <= 200
    guide = emergency_guide.GUIDES[EmergencyKind.FLOOD]
    assert list(website.body["advice"]) == list(guide.precautions)
    assert [entry["number"] for entry in website.body["numbers"]] == ["1122", "115", "15"]
    db.refresh(alert)
    assert (alert.email_status, alert.email_sent, alert.email_failed) == ("done", 7, 0)
    _drain(db, mail_settings)
    assert len(website.to) == 7


def test_the_email_over_smtp_says_the_same() -> None:
    alert = EmergencyAlert(
        kind=EmergencyKind.SNOW,
        title="Snow and cold warning: Murree",
        message="Heavy <snow> in Murree.",
        source=AlertSource.PMD,
        started_at=datetime(2026, 12, 27, 4, 5, tzinfo=timezone.utc),
        expires_at=datetime(2026, 12, 28, 17, 42),  # as SQLite gives it back
    )
    subject, text, html = emergency_email._compose(alert)
    assert subject == alert.title
    for part in (text, html):
        for line in emergency_guide.GUIDES[EmergencyKind.SNOW].precautions:
            assert line in part
        for number in ("1122", "115", "15"):
            assert number in part
        assert "27 December 2026, 9:05 AM" in part
        assert "28 December 2026, 10:42 PM" in part
        assert "http" not in part
    assert "<snow>" not in html


def test_gmails_limit_only_delays_the_rest(db, make_user, monkeypatch, mail_settings) -> None:
    website = _Website(monkeypatch)
    people = [make_user(email=f"p{i}@mail.pk").email for i in range(5)]
    alert = emergency_service.handle_event(db, mail_settings, _event())
    website.answer = lambda to: {"handled": 2, "failed": 0, "limit": True}

    _drain(db, mail_settings)
    db.refresh(alert)
    assert (alert.email_status, alert.email_sent) == ("sending", 2)
    assert "limit" in alert.email_problem
    _drain(db, mail_settings)  # not before its time
    assert website.to == people[:2]

    website.answer = None
    emergency_service.resume_emails(db, mail_settings, alert)
    _drain(db, mail_settings)
    assert website.to == people
    db.refresh(alert)
    assert (alert.email_status, alert.email_sent) == ("done", 5)


def test_a_broken_website_stops_after_ten_tries(db, make_user, monkeypatch, mail_settings) -> None:
    admin = make_user(email="boss@mail.pk", role=UserRole.ADMIN)
    website = _Website(monkeypatch)
    website.answer = lambda to: 502
    alert = emergency_service.handle_event(db, mail_settings, _event())

    for _ in range(12):
        alert.email_next_at = None
        db.commit()
        emergency_email.send_next_batch(db, mail_settings)

    db.refresh(alert)
    assert (alert.email_status, alert.email_tries, alert.email_sent) == ("stopped", 10, 0)
    assert _notices(db, admin)[-1] == "Emergency emails have stopped"


def test_ending_an_alert_stops_its_emails(db, make_user, monkeypatch, mail_settings) -> None:
    website = _Website(monkeypatch)
    make_user(email="p@mail.pk")
    alert = emergency_service.handle_event(db, mail_settings, _event())
    emergency_service.end_alert(db, alert)
    _drain(db, mail_settings)
    assert website.to == []
    assert alert.email_status == "stopped"


def test_two_servers_do_not_send_the_same_batch(db, make_user, monkeypatch, mail_settings) -> None:
    from app.db.session import get_session_factory

    make_user(email="p@mail.pk")
    website = _Website(monkeypatch)
    emergency_service.handle_event(db, mail_settings, _event())

    def answer(to):
        # While this batch is going out, the other server looks for work.
        with get_session_factory()() as other:
            assert emergency_email.send_next_batch(other, mail_settings) is False
        return {"handled": len(to), "failed": 0, "limit": False}

    website.answer = answer
    _drain(db, mail_settings)
    assert website.to == ["p@mail.pk"]


def test_without_email_the_notice_still_goes_out(db, make_user) -> None:
    citizen = make_user(email="c@mail.pk")
    alert = _handle(db)
    assert alert.email_status == "off"
    assert _notices(db, citizen)


# ---------------------------------------------------------------------------
# Administrators
# ---------------------------------------------------------------------------
def test_an_administrator_starts_corrects_and_ends(
    db, client, api_prefix, admin_headers, auth_headers
) -> None:
    base = f"{api_prefix}/emergency"
    alert = client.post(
        f"{base}/alerts", headers=admin_headers, json={"kind": "flood", "area": "Lahore"}
    )
    assert alert.status_code == 201, alert.text
    alert_id = alert.json()["id"]

    seen = client.get(f"{base}/now", headers=auth_headers).json()["alerts"]
    assert [a["title"] for a in seen] == ["Flood warning: Lahore"]
    assert "email_total" not in seen[0]

    text = "The canal is over its bank near Thokar. Stay away from it."
    edited = client.patch(
        f"{base}/alerts/{alert_id}", headers=admin_headers, json={"message": text, "hours": 6}
    )
    assert edited.json()["message"] == text
    assert client.post(f"{base}/alerts/{alert_id}/end", headers=admin_headers).status_code == 200
    assert client.get(f"{base}/now", headers=auth_headers).json()["alerts"] == []
    assert client.get(f"{base}/alerts", headers=auth_headers).json()["meta"]["total_items"] == 1


def test_citizens_and_workers_cannot_touch_alerts(
    client, api_prefix, auth_headers, worker_headers
) -> None:
    body = {"kind": "flood", "area": "Lahore"}
    for headers in (auth_headers, worker_headers):
        for method, path in (
            ("post", "alerts"),
            ("get", "status"),
            ("get", "admin/alerts"),
            ("get", "hospitals"),
            ("post", "practice"),
        ):
            sent = {} if method == "get" else {"json": body}
            answer = getattr(client, method)(
                f"{api_prefix}/emergency/{path}", headers=headers, **sent
            )
            assert answer.status_code == 403, path
    assert client.get(f"{api_prefix}/emergency/now").status_code == 401


@pytest.mark.parametrize("example", ["Password123!", DEMO_PASSWORD])
def test_online_a_public_password_opens_nothing(
    client, api_prefix, make_user, login, example
) -> None:
    live = get_settings().model_copy(update={"APP_ENV": "production"})
    client.app.dependency_overrides[get_settings] = lambda: live
    try:
        make_user(email="a1@city.gov.pk", role=UserRole.ADMIN, password=example)
        make_user(email="a2@city.gov.pk", role=UserRole.ADMIN, password="my-own-password")
        body = {"kind": "flood", "area": "Lahore"}
        public = login("a1@city.gov.pk", example)
        own = login("a2@city.gov.pk", "my-own-password")

        refused = client.post(f"{api_prefix}/emergency/alerts", headers=public, json=body)
        assert refused.status_code == 403
        assert "example password" in refused.json()["error"]["message"]
        assert client.get(f"{api_prefix}/emergency/sos", headers=public).status_code == 403
        assert client.get(f"{api_prefix}/emergency/sos", headers=own).status_code == 200
        # The page tells the administrator about it before anything is pressed.
        for who, locked in ((public, True), (own, False)):
            status = client.get(f"{api_prefix}/emergency/status", headers=who).json()
            assert status["needs_own_password"] is locked
        started = client.post(f"{api_prefix}/emergency/alerts", headers=own, json=body)
        assert started.status_code == 201
        # And nobody can be scared with a made-up earthquake online.
        practice = client.post(
            f"{api_prefix}/emergency/practice", headers=own, json={"kind": "flood"}
        )
        assert practice.status_code == 403
    finally:
        client.app.dependency_overrides.clear()


@pytest.mark.parametrize("kind", [kind.value for kind in EmergencyKind])
def test_practice_takes_the_same_road(client, api_prefix, admin_headers, kind) -> None:
    for _ in range(4):  # can be repeated, and does not use up the daily number
        answer = client.post(
            f"{api_prefix}/emergency/practice", headers=admin_headers, json={"kind": kind}
        )
        assert answer.status_code == 201
        assert answer.json()["announced_at"]
    now = client.get(f"{api_prefix}/emergency/now", headers=admin_headers).json()
    assert [a["source"] for a in now["alerts"]] == ["practice"]


# ---------------------------------------------------------------------------
# The watcher
# ---------------------------------------------------------------------------
def test_one_broken_source_does_not_stop_the_others(db, monkeypatch) -> None:
    def broken(now):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(emergency_feeds, "fetch_quakes", broken)
    monkeypatch.setattr(emergency_feeds, "fetch_pmd_warnings", lambda now: [_event()])
    monkeypatch.setattr(emergency_feeds, "fetch_gdacs", lambda now: [])
    monkeypatch.setattr(
        emergency_watch,
        "_health",
        {s: emergency_watch.SourceHealth(s) for s, _, _ in emergency_watch._SOURCES},
    )

    emergency_watch.check_sources(get_settings())

    working = {h.source: h.is_working for h in emergency_watch.source_health()}
    assert working == {"usgs": False, "pmd": True, "gdacs": True}
    assert db.scalar(select(EmergencyAlert.title)) == "Flood warning: Punjab"


def test_the_watcher_starts_and_stops_with_the_server(monkeypatch) -> None:
    from fastapi.testclient import TestClient

    from app.main import create_app

    monkeypatch.setattr(emergency_watch, "check_sources", lambda settings: None)
    watching = create_app(get_settings().model_copy(update={"EMERGENCY_WATCH_ENABLED": True}))
    import threading

    with TestClient(watching):
        names = {thread.name for thread in threading.enumerate()}
        assert {
            "emergency-calls",
            "emergency-sources",
            "emergency-emails",
            "emergency-popups",
        } <= names
    names = {thread.name for thread in threading.enumerate()}
    assert not any(name.startswith("emergency-") for name in names)


def test_the_hospital_list_that_ships_is_usable() -> None:
    import json

    rows = json.loads(
        (emergency_feeds.PROJECT_DIR / "app" / "data" / "hospitals_pk.json").read_text("utf-8")
    )
    assert len(rows) > 1500
    assert len({row[0] for row in rows}) == len(rows)
    limits = {name: Hospital.__table__.c[name].type.length for name in ("name", "city", "phone")}
    for _ref, name, city, _address, phone, latitude, longitude in rows:
        assert name and len(name) <= limits["name"]
        assert len(city) <= limits["city"] and len(phone) <= limits["phone"]
        assert 23 < latitude < 38 and 60 < longitude < 78
