"""The part of the server that keeps watch, with nobody at a screen.

Four small loops, each in a thread of its own so that a slow source cannot
hold up a call for help:

* calls: pass on what no hospital answered;
* sources: look for new earthquakes, weather warnings and other disasters;
* emails: send what is waiting;
* pop-ups: the same for browsers.

Runs in production, or with ``EMERGENCY_WATCH_ENABLED``. Exactly one server per database
should have it on; a second one would do no harm, only double the work.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Callable

from app.core.config import Settings
from app.core.enums import AlertSource
from app.core.logging import get_logger
from app.db.base import utcnow
from app.db.session import get_session_factory
from app.services.emergency import emergency_feeds, emergency_service, sos_service
from app.services.messages import emergency_email, popup_service

logger = get_logger(__name__)

__all__ = ["SourceHealth", "Watcher", "check_sources", "source_health"]


@dataclass(frozen=True, slots=True)
class SourceHealth:
    """When a source was last asked, and whether it answered."""

    source: AlertSource
    checked_at: datetime | None = None
    answered_at: datetime | None = None
    is_working: bool | None = None


#: Source, how to ask it, and how often.
_SOURCES: tuple[
    tuple[AlertSource, Callable[[datetime], list[emergency_feeds.Event]], timedelta], ...
] = (
    (AlertSource.USGS, lambda now: emergency_feeds.fetch_quakes(now), timedelta(minutes=2)),
    (AlertSource.PMD, lambda now: emergency_feeds.fetch_pmd_warnings(now), timedelta(minutes=5)),
    (AlertSource.GDACS, lambda now: emergency_feeds.fetch_gdacs(now), timedelta(minutes=30)),
)

_health: dict[AlertSource, SourceHealth] = {
    source: SourceHealth(source) for source, _, _ in _SOURCES
}


def source_health() -> list[SourceHealth]:
    return list(_health.values())


def check_sources(settings: Settings) -> None:
    """Ask every source that is due and act on what it says."""
    for source, fetch, every in _SOURCES:
        now = utcnow()
        last = _health[source].checked_at
        if last is not None and now - last < every:
            continue
        try:
            events = fetch(now)
        except Exception as exc:  # one broken source must not stop the others
            logger.warning("Source %s failed: %s", source.value, type(exc).__name__)
            _health[source] = replace(_health[source], checked_at=now, is_working=False)
            continue
        _health[source] = SourceHealth(source, now, now, True)
        for event in events:
            with get_session_factory()() as db:
                emergency_service.handle_event(db, settings, event)


def _pass_on_calls(settings: Settings) -> None:
    with get_session_factory()() as db:
        sos_service.pass_on_unanswered(db, settings)


def _send_popups(settings: Settings) -> None:
    with get_session_factory()() as db:
        popup_service.send_waiting(db, settings)


class Watcher:
    """Starts and stops the loops with the server."""

    def __init__(self, settings: Settings) -> None:
        """Four jobs, each in its own thread, with the seconds between two rounds."""
        self._settings = settings
        self._stop = threading.Event()
        self._threads = [
            threading.Thread(
                target=self._loop, args=(name, seconds, step), name=name, daemon=True
            )
            for name, seconds, step in (
                ("emergency-calls", 15, _pass_on_calls),
                ("emergency-sources", 30, check_sources),
                ("emergency-emails", 10, self._send_emails),
                ("emergency-popups", 5, _send_popups),
            )
        ]

    def start(self) -> None:
        for thread in self._threads:
            thread.start()
        logger.info("Watching for natural disasters")

    def stop(self) -> None:
        self._stop.set()
        for thread in self._threads:
            thread.join(timeout=5)

    def _send_emails(self, settings: Settings) -> None:
        while not self._stop.is_set():
            with get_session_factory()() as db:
                if not emergency_email.send_next_batch(db, settings):
                    return

    def _loop(self, name: str, seconds: int, step: Callable[[Settings], None]) -> None:
        # A short wait first: the server should answer people before anything else.
        while not self._stop.wait(seconds):
            try:
                step(self._settings)
            except Exception as exc:  # try again next time, never die
                logger.exception("%s failed: %s", name, type(exc).__name__)
