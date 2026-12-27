"""The backup AI (Groq) steps in when Gemini is down, and only then.

No request leaves the machine: httpx is given a fake transport.
"""

from __future__ import annotations

import inspect
import json
from collections.abc import Iterator

import httpx
import pytest

from app.api.v1.endpoints import ai as ai_endpoints
from app.api.v1.endpoints import report_photos
from app.core.config import get_settings
from app.core.enums import ReportCategory, ReportPriority
from app.services.ai import ai_service, groq_service, vision_service
from app.services.reports import image_storage_service, spam_filter_service

_PHOTO = b"\xff\xd8\xff" + b"0" * 64
_PHOTO_ANSWER = {
    "category": "road_damage",
    "priority": "medium",
    "title": "Deep pothole on travel lane",
    "description": "Wide pothole with cracked asphalt around it.",
    "confidence": 0.9,
    "spam_score": 0.0,
    "is_spam": False,
    "issue_detected": True,
}


class FakeProviders:
    """Stands in for both AIs and remembers who was asked."""

    def __init__(self) -> None:
        self.gemini = httpx.Response(503, json={"error": {"status": "UNAVAILABLE"}})
        self.groq: list[httpx.Response] = []
        self.asked: list[str] = []
        self.last_body: dict = {}

    def groq_says(self, answer: dict) -> None:
        content = json.dumps(answer)
        self.groq.append(
            httpx.Response(200, json={"choices": [{"message": {"content": content}}]})
        )

    def handle(self, request: httpx.Request) -> httpx.Response:
        if "googleapis" in request.url.host:
            self.asked.append("gemini")
            return self.gemini
        self.asked.append("groq")
        self.last_body = json.loads(request.content)
        return self.groq.pop(0)


@pytest.fixture
def providers(monkeypatch: pytest.MonkeyPatch) -> Iterator[FakeProviders]:
    fake = FakeProviders()
    real_client = httpx.Client
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kw: real_client(**kw, transport=httpx.MockTransport(fake.handle)),
    )
    with monkeypatch.context() as env:
        env.setenv("GEMINI_API_KEY", "test-gemini")
        env.setenv("GROQ_API_KEY", "test-groq")
        get_settings.cache_clear()
        ai_service.clear_classification_cache()
        yield fake
    get_settings.cache_clear()
    ai_service.clear_classification_cache()


def test_photo_goes_to_the_backup_after_one_failed_try(providers: FakeProviders) -> None:
    providers.groq_says(_PHOTO_ANSWER)
    result = vision_service.analyze_report_photo(_PHOTO)
    assert result.source == "groq"
    assert result.category == ReportCategory.ROAD_DAMAGE
    assert providers.asked == ["gemini", "groq"]
    picture = providers.last_body["messages"][0]["content"][1]["image_url"]["url"]
    assert picture.startswith("data:image/jpeg;base64,")


def test_backup_is_left_alone_while_gemini_answers(providers: FakeProviders) -> None:
    text = json.dumps(_PHOTO_ANSWER)
    providers.gemini = httpx.Response(
        200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]}
    )
    assert vision_service.analyze_report_photo(_PHOTO).source == "gemini"
    assert providers.asked == ["gemini"]


def test_photo_unavailable_only_when_both_are_down(providers: FakeProviders) -> None:
    providers.groq.append(httpx.Response(500, json={"error": {"message": "down"}}))
    with pytest.raises(vision_service.VisionUnavailableError):
        vision_service.analyze_report_photo(_PHOTO)


def test_unreadable_photo_is_not_reported_as_an_outage(providers: FakeProviders) -> None:
    providers.groq.append(
        httpx.Response(400, json={"error": {"message": "invalid image data"}})
    )
    with pytest.raises(vision_service.PhotoNotRecognizedError):
        vision_service.analyze_report_photo(_PHOTO)


def test_short_rate_limit_is_waited_out(
    providers: FakeProviders, monkeypatch: pytest.MonkeyPatch
) -> None:
    waits: list[float] = []
    monkeypatch.setattr(groq_service.time, "sleep", waits.append)
    providers.groq.append(httpx.Response(429, headers={"retry-after": "3"}, json={}))
    providers.groq_says(_PHOTO_ANSWER)
    assert vision_service.analyze_report_photo(_PHOTO).source == "groq"
    assert waits == [3.0]


def test_long_rate_limit_gives_up_at_once(
    providers: FakeProviders, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(groq_service.time, "sleep", lambda _s: pytest.fail("waited"))
    providers.groq.append(httpx.Response(429, headers={"retry-after": "50"}, json={}))
    with pytest.raises(vision_service.VisionUnavailableError):
        vision_service.analyze_report_photo(_PHOTO)


def test_text_classification_uses_the_backup(providers: FakeProviders) -> None:
    providers.groq_says({"category": "other", "priority": "urgent", "confidence": 0.8})
    result = ai_service.classify_report("Strange smell", "It is strong near the school.")
    assert (result.source, result.priority) == ("groq", ReportPriority.URGENT)
    suggestion = ai_service.suggest_category("Strange smell", "It is strong near the school.")
    assert suggestion is not None and suggestion.source == "ai"
    assert providers.asked == ["gemini", "groq"]


def test_nonsense_from_the_backup_falls_through_to_keywords(providers: FakeProviders) -> None:
    providers.groq_says({"category": "spaceship", "priority": "urgent", "confidence": 1})
    result = ai_service.classify_report("Pothole", "A pothole in the road.")
    assert result.source == "deterministic"
    assert result.category == ReportCategory.ROAD_DAMAGE


def test_junk_check_uses_the_backup(providers: FakeProviders) -> None:
    providers.groq_says({"spam_score": 0.97, "reason": "Advertising."})
    verdict = spam_filter_service.assess_text("Buy cheap phones", "Call this number today.")
    assert (verdict.source, verdict.is_spam) == ("groq", True)


def test_slow_photo_endpoints_run_in_threads() -> None:
    """As ``async def`` they would block every other request while they wait."""
    for endpoint in (
        ai_endpoints.vision_analyze,
        ai_endpoints.vision_verify_resolution,
        report_photos.upload_photo,
    ):
        assert not inspect.iscoroutinefunction(endpoint)


def test_online_photo_address(monkeypatch: pytest.MonkeyPatch) -> None:
    with monkeypatch.context() as env:
        env.setenv("SUPABASE_URL", "https://xyz.supabase.co/")
        get_settings.cache_clear()
        url = image_storage_service.SupabaseImageStorage("report-photos").url("1/a b.jpg")
    get_settings.cache_clear()
    assert url == "https://xyz.supabase.co/storage/v1/object/public/report-photos/1/a%20b.jpg"
