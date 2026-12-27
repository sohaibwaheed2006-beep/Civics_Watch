"""The official sources of news about natural disasters.

* **USGS** publishes every earthquake a few minutes after it happens. Nobody
  can predict one, so an alert always comes after the shaking.
* **Pakistan Meteorological Department (PMD)** publishes its warnings as CAP,
  the international format for public alerts: floods, storms, heat, snow,
  landslides, cyclones and tsunamis.
* **GDACS** (United Nations and European Commission) lists large floods,
  cyclones and forest fires.

This module fetches, reads and judges. It holds no state and writes nothing:
:mod:`app.services.emergency.emergency_service` decides what happens with an event.
"""

from __future__ import annotations

import json
import math
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any
from urllib.parse import urlsplit

from app.core.config import PROJECT_DIR
from app.core.enums import AlertSource, EmergencyKind
from app.core.logging import get_logger
from app.services.reports.duplicate_detection_service import haversine_meters

logger = get_logger(__name__)

__all__ = [
    "Event",
    "distance_km",
    "expected_shaking",
    "fetch_gdacs",
    "fetch_pmd_warnings",
    "fetch_quakes",
    "read_gdacs",
    "read_pmd_warning",
    "read_quakes",
]

USGS_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson"
PMD_URL = "https://cap-sources.s3.amazonaws.com/pk-pmd-en/rss.xml"
GDACS_URL = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"

_TIMEOUT_SECONDS = 20
_MAX_BYTES = 5_000_000

#: Weakest earthquake worth an alert, and the shaking it must cause in a town.
#: 4.5 on the Mercalli scale is "felt indoors by many, dishes rattle". Tried on
#: every earthquake from 2016 to 2026: 2 to 5 alerts a year, and it includes
#: Mirpur 2019, Harnai 2021 and Khuzdar 2026.
_MIN_MAGNITUDE = 5.0
_MIN_SHAKING = 4.5
#: An earthquake found later than this (the server slept) is old news.
_QUAKE_NEWS_HOURS = 3
_QUAKE_ALERT_HOURS = 24

_CAP = "{urn:oasis:names:tc:emergency:cap:1.2}"
_DRILL = re.compile(r"\b(test|drill|exercise)\b", re.I)


@dataclass(frozen=True, slots=True)
class Event:
    """Something an official source says is happening."""

    kind: EmergencyKind
    source: AlertSource
    source_id: str
    area: str
    #: What the source says, in plain sentences. All the AI gets to work with.
    facts: str
    url: str
    issued_at: datetime
    expires_at: datetime
    magnitude: float | None = None
    latitude: float | None = None
    longitude: float | None = None
    #: Set when a person must decide, with the reason.
    held_because: str | None = None
    #: The source does not say plainly that this is a disaster; ask the AI.
    unclear: bool = False


# ---------------------------------------------------------------------------
# Places
# ---------------------------------------------------------------------------
def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    return haversine_meters(lat1, lng1, lat2, lng2) / 1000


@lru_cache(maxsize=1)
def _towns() -> list[tuple[str, float, float, bool]]:
    """Cities and towns of Pakistan (OpenStreetMap)."""
    path = PROJECT_DIR / "app" / "data" / "places_pk.json"
    return [tuple(row) for row in json.loads(path.read_text(encoding="utf-8"))]


# ---------------------------------------------------------------------------
# Fetching
# ---------------------------------------------------------------------------
def _get(url: str, params: dict[str, str] | None = None) -> bytes:
    """Download a small public file. Raises ``httpx.HTTPError`` on failure."""
    import httpx  # local import, as in the AI services

    with httpx.Client(timeout=_TIMEOUT_SECONDS) as client:
        with client.stream("GET", url, params=params) as response:
            response.raise_for_status()
            data = bytearray()
            for chunk in response.iter_bytes():
                data += chunk
                if len(data) > _MAX_BYTES:
                    raise ValueError("answer is too large")
    return bytes(data)


def _xml(data: bytes) -> ET.Element:
    # None of these files has a document type. Refusing one shuts out the
    # tricks that make a small file unpack into gigabytes.
    if b"<!DOCTYPE" in data or b"<!ENTITY" in data:
        raise ValueError("unexpected document type")
    return ET.fromstring(data.strip())


# ---------------------------------------------------------------------------
# Earthquakes (USGS)
# ---------------------------------------------------------------------------
def expected_shaking(magnitude: float, distance: float) -> float:
    """Shaking on the Mercalli scale, ``distance`` km from the source.

    Allen, Wald and Worden (2012), "Intensity attenuation for active crustal
    regions": the formula behind USGS's own first estimates.
    """
    near = -0.209 + 2.042 * math.exp(magnitude - 5)
    shaking = 2.085 + 1.428 * magnitude - 1.402 * math.log(math.hypot(distance, near))
    if distance > 50:
        shaking += 0.078 * math.log(distance / 50)
    return shaking


def read_quakes(payload: dict[str, Any], *, now: datetime) -> list[Event]:
    """Recent earthquakes strong enough to be felt in a Pakistani town."""
    events = []
    for feature in payload["features"]:
        details = feature["properties"]
        longitude, latitude, depth = feature["geometry"]["coordinates"]
        magnitude = details.get("mag")
        at = datetime.fromtimestamp(details["time"] / 1000, timezone.utc)
        if (
            details.get("type") != "earthquake"
            or details.get("status") == "deleted"
            or magnitude is None
            or magnitude < _MIN_MAGNITUDE
            or now - at > timedelta(hours=_QUAKE_NEWS_HOURS)
        ):
            continue

        depth = max(depth or 0.0, 0.0)
        shaking, town, away = max(
            (
                expected_shaking(
                    magnitude,
                    math.hypot(distance_km(latitude, longitude, lat, lng), depth),
                ),
                name,
                distance_km(latitude, longitude, lat, lng),
            )
            for name, lat, lng, _city in _towns()
        )
        if shaking < _MIN_SHAKING:
            continue

        local = at + timedelta(hours=5)  # Pakistan has no summer time
        where = f"{town}, Pakistan" if away < 10 else f"about {away:.0f} km from {town}"
        events.append(
            Event(
                kind=EmergencyKind.EARTHQUAKE,
                source=AlertSource.USGS,
                source_id=f"usgs:{feature['id']}",
                area=town,
                facts=(
                    f"An earthquake of magnitude {magnitude:.1f} happened at "
                    f"{local:%H:%M} Pakistan time on {local.day} {local:%B %Y}, "
                    f"{where}, {depth:.0f} km deep. It was measured by the US "
                    "Geological Survey."
                ),
                url=str(details.get("url") or ""),
                issued_at=at,
                expires_at=at + timedelta(hours=_QUAKE_ALERT_HOURS),
                magnitude=round(float(magnitude), 1),
                latitude=latitude,
                longitude=longitude,
            )
        )
    return events


def fetch_quakes(now: datetime) -> list[Event]:
    return read_quakes(json.loads(_get(USGS_URL)), now=now)


# ---------------------------------------------------------------------------
# Weather warnings (Pakistan Meteorological Department)
# ---------------------------------------------------------------------------
#: What a bulletin is about, by its words. The first match wins, so "Torrential
#: rains and river flooding" is a flood. Tried on every bulletin since 2025.
_PMD_WORDS: tuple[tuple[EmergencyKind, re.Pattern[str]], ...] = tuple(
    (kind, re.compile(words, re.I))
    for kind, words in (
        (EmergencyKind.TSUNAMI, r"tsunami"),
        (EmergencyKind.CYCLONE, r"(?<!anti)(?<!anti-)cyclon(?!ic circulation)"),
        (EmergencyKind.FLOOD, r"flood|\bglof\b"),
        (EmergencyKind.LANDSLIDE, r"land ?slid|mud ?slid"),
        (EmergencyKind.HEATWAVE, r"heat ?-?wave|extreme heat"),
        # Nearly every winter forecast ends with "(snow over the hills)".
        (EmergencyKind.SNOW, r"snow(?!\w* over the hills)|blizzard|avalanche|cold ?-?wave"),
        (EmergencyKind.STORM, r"storm|thunder|torrential|hail|heavy ?(?:rain|falls?|downpour)"),
    )
)
#: Rain and snow come every week, so only a severe warning about them counts.
_EVERYDAY = (EmergencyKind.STORM, EmergencyKind.SNOW)


def _kind_in(text: str) -> EmergencyKind | None:
    return next((kind for kind, words in _PMD_WORDS if words.search(text)), None)


def _tidy(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\u2022", " ")).strip()


def _area_name(areas: list[str]) -> str:
    """The warning's own words, made readable: "North of Pakistan"."""
    name = ", ".join(dict.fromkeys(areas)) or "Pakistan"
    name = re.sub(r"\bthe country\b|\bcountry\b", "Pakistan", name)
    name = re.sub(r"^(?:the )?whole Pakistan$", "All of Pakistan", name, flags=re.I)
    name = re.sub(r"\bG\.?B\b\.?", "Gilgit-Baltistan", name)
    name = re.sub(r"\bkhyber(.)pakhtunkhwa\b", r"Khyber\1Pakhtunkhwa", name, flags=re.I)
    return (name[:1].upper() + name[1:])[:200]


def read_pmd_warning(data: bytes, *, url: str, now: datetime) -> Event | None:
    """One CAP file. ``None`` unless it warns about a disaster."""
    alert = _xml(data)
    info = alert.find(f"{_CAP}info")
    if info is None:
        return None

    def of(element: ET.Element, name: str) -> str:
        return _tidy(element.findtext(f"{_CAP}{name}") or "")

    severity = of(info, "severity")
    if severity not in ("Moderate", "Severe", "Extreme") or of(alert, "msgType") == "Cancel":
        return None
    is_severe = severity != "Moderate"
    headline, name = of(info, "headline"), of(info, "event")
    if _DRILL.search(headline) or _DRILL.search(name):
        return None
    description = of(info, "description")
    advice = of(info, "instruction")
    named = _kind_in(f"{headline} {name}")
    kind = named
    if is_severe:
        kind = named or _kind_in(f"{description} {advice}")
    elif named in _EVERYDAY:
        return None
    if kind is None:
        return None

    issued = datetime.fromisoformat(of(alert, "sent"))
    expires = datetime.fromisoformat(of(info, "expires"))
    if expires <= now:
        return None
    onset = of(info, "onset")
    status = of(alert, "status")
    if status not in ("Actual", "Test"):
        return None

    areas = [of(area, "areaDesc") for area in info.findall(f"{_CAP}area")]
    times = f"until {expires.day} {expires:%B %Y}"
    if onset:
        begins = datetime.fromisoformat(onset)
        times = f"from {begins.day} {begins:%B %Y} {times}"
    return Event(
        kind=kind,
        source=AlertSource.PMD,
        source_id=f"pmd:{of(alert, 'identifier')}"[:200],
        area=_area_name([area for area in areas if area]),
        facts=(
            f"The Pakistan Meteorological Department warns: {headline}. The "
            f"warning is valid {times}. {description} {advice}"
        ).strip()[:3000],
        url=url,
        issued_at=issued.astimezone(timezone.utc),
        expires_at=expires.astimezone(timezone.utc),
        # PMD marks some of its real warnings as tests. The format says to
        # ignore those, so nobody is woken up by one without a person looking.
        held_because=(
            None
            if status == "Actual"
            else "The weather office marked this warning as a test."
        ),
        unclear=named is None or not is_severe,
    )


def fetch_pmd_warnings(now: datetime) -> list[Event]:
    """Warnings among the latest PMD bulletins."""
    feed = _xml(_get(PMD_URL))
    home = urlsplit(PMD_URL).netloc
    links = [(item.findtext("link") or "").strip() for item in feed.iter("item")]
    events = []
    for link in links[:15]:
        parts = urlsplit(link)
        if parts.scheme != "https" or parts.netloc != home:
            continue
        event = _pmd_file(link, now)
        if event is not None:
            events.append(event)
    # Oldest first, so a newer bulletin extends the older one.
    return sorted(events, key=lambda event: event.issued_at)


#: Files never change once published, so each is downloaded once.
_pmd_files: dict[str, bytes] = {}


def _pmd_file(link: str, now: datetime) -> Event | None:
    """One bulletin of the weather service. Each is downloaded only once."""
    if link not in _pmd_files:
        if len(_pmd_files) >= 100:
            _pmd_files.clear()
        _pmd_files[link] = _get(link)
    try:
        return read_pmd_warning(_pmd_files[link], url=link, now=now)
    except (ET.ParseError, ValueError) as exc:
        # One unreadable bulletin must not hide the others.
        logger.warning("Unreadable PMD bulletin %s: %s", link, type(exc).__name__)
        return None


# ---------------------------------------------------------------------------
# Large disasters (GDACS)
# ---------------------------------------------------------------------------
#: Its code, our kind, and what to call it.
_GDACS_KINDS = {
    "FL": (EmergencyKind.FLOOD, "large flood"),
    "TC": (EmergencyKind.CYCLONE, "tropical cyclone"),
    "WF": (EmergencyKind.WILDFIRE, "large forest fire"),
}


def read_gdacs(payload: dict[str, Any], *, now: datetime) -> list[Event]:
    """Large disasters GDACS says are going on in Pakistan now."""
    events = []
    for feature in payload.get("features", []):
        details = feature["properties"]
        countries = {
            country.get("iso3") for country in details.get("affectedcountries") or []
        } | {details.get("iso3")}
        if (
            details.get("eventtype") not in _GDACS_KINDS
            or "PAK" not in countries
            or details.get("alertlevel") not in ("Orange", "Red")
            or str(details.get("iscurrent")).lower() != "true"
        ):
            continue
        kind, what = _GDACS_KINDS[details["eventtype"]]
        longitude, latitude = feature["geometry"]["coordinates"][:2]
        began = datetime.fromisoformat(details["fromdate"])
        began = began if began.tzinfo else began.replace(tzinfo=timezone.utc)
        away, town = min(
            (distance_km(latitude, longitude, lat, lng), town)
            for town, lat, lng, _city in _towns()
        )
        if kind == EmergencyKind.CYCLONE:
            # The point is the middle of its whole path, not where it is now.
            area, where = "Coast of Pakistan", "near the coast of Pakistan"
        elif away < 100:
            area, where = f"Around {town}", f"in Pakistan, around {town}"
        else:
            area, where = "Pakistan", "in Pakistan"
        events.append(
            Event(
                kind=kind,
                source=AlertSource.GDACS,
                source_id=f"gdacs:{details['eventtype']}{details['eventid']}",
                area=area,
                facts=(
                    "The Global Disaster Alert and Coordination System of the "
                    "United Nations and the European Commission reports a "
                    f"{what} {where}, since {began.day} {began:%B %Y}. Its level "
                    f"is {details['alertlevel']}."
                ),
                url=str((details.get("url") or {}).get("report") or ""),
                issued_at=began,
                # As long as GDACS lists it, each look moves this forward.
                expires_at=now + timedelta(hours=48),
                latitude=latitude,
                longitude=longitude,
            )
        )
    return events


def fetch_gdacs(now: datetime) -> list[Event]:
    """Large disasters in Pakistan of the last 30 days, from the GDACS list."""
    data = _get(
        GDACS_URL,
        {
            "eventlist": ";".join(_GDACS_KINDS),
            "country": "Pakistan",
            "fromdate": f"{now - timedelta(days=30):%Y-%m-%d}",
            "todate": f"{now:%Y-%m-%d}",
        },
    )
    # An empty answer (204) means there is nothing.
    return read_gdacs(json.loads(data), now=now) if data.strip() else []
