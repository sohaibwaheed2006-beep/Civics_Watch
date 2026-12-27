"""Backup AI: Groq, asked only when Gemini does not answer.

One function, :func:`ask_json`, sends a prompt (and a photo if there is one)
and returns the answer as a dict. Each caller keeps its own rules for what a
usable answer looks like, so both providers are judged the same way.

The free Groq plan allows only a few photo answers a minute. That is enough to
bridge an outage, not to replace Gemini.
"""

from __future__ import annotations

import base64
import json
import time
from typing import Any

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)

__all__ = ["GroqRejectedInput", "GroqUnavailable", "ask_json"]

_URL = "https://api.groq.com/openai/v1/chat/completions"

#: Longest pause worth making a person wait for when Groq says "slow down".
_MAX_WAIT_SECONDS = 8.0


class GroqUnavailable(Exception):
    """Groq could not be reached, refused the call or gave no usable answer."""


class GroqRejectedInput(Exception):
    """Groq answered, but it cannot open this picture."""


def _retry_after(response: Any) -> float | None:
    """Seconds until Groq takes another request, if that is soon enough."""
    try:
        wait = float(response.headers.get("retry-after", ""))
    except ValueError:
        return None
    return wait if 0 <= wait <= _MAX_WAIT_SECONDS else None


def ask_json(
    settings: Settings,
    *,
    prompt: str,
    schema: dict[str, Any],
    timeout: float,
    image: bytes | None = None,
    mime_type: str = "image/jpeg",
) -> dict[str, Any]:
    """Ask Groq for an answer that follows ``schema``."""
    import httpx  # local import, as in the other AI services

    if image is None:
        model, effort = settings.GROQ_TEXT_MODEL, "low"
        content: Any = prompt
    else:
        model, effort = settings.GROQ_VISION_MODEL, "none"
        encoded = base64.b64encode(image).decode("ascii")
        content = [
            {"type": "text", "text": prompt},
            {
                "type": "image_url",
                "image_url": {"url": f"data:{mime_type};base64,{encoded}"},
            },
        ]
    body = {
        "model": model,
        "messages": [{"role": "user", "content": content}],
        "temperature": 0.1,
        "max_completion_tokens": 700,
        "reasoning_effort": effort,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "answer", "schema": schema},
        },
    }

    try:
        with httpx.Client(timeout=timeout) as client:
            headers = {"Authorization": f"Bearer {settings.GROQ_API_KEY}"}
            response = client.post(_URL, headers=headers, json=body)
            wait = _retry_after(response) if response.status_code == 429 else None
            if wait is not None:
                logger.warning("Groq is busy, asking again in %.1fs", wait)
                time.sleep(wait)
                response = client.post(_URL, headers=headers, json=body)
    except httpx.HTTPError as exc:
        logger.warning("Groq request failed: %s", type(exc).__name__)
        raise GroqUnavailable(type(exc).__name__) from exc

    if response.status_code != 200:
        try:
            message = str(response.json()["error"]["message"])[:200]
        except (ValueError, KeyError, TypeError):
            message = "unparseable error body"
        logger.warning("Groq HTTP %s: %s", response.status_code, message)
        if response.status_code == 400 and "image" in message.lower():
            raise GroqRejectedInput(message)
        raise GroqUnavailable(f"HTTP {response.status_code}")

    try:
        answer = json.loads(response.json()["choices"][0]["message"]["content"])
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        logger.warning("Groq returned an unexpected shape")
        raise GroqUnavailable("unusable answer") from exc
    if not isinstance(answer, dict):
        raise GroqUnavailable("answer was not a JSON object")
    return answer
