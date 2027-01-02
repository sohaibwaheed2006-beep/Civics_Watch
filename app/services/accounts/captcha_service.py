"""The "are you human?" check (Cloudflare Turnstile).

The website shows the box and sends along the answer it got. Only Cloudflare
can say whether that answer is real, so it is asked here: a robot that skips
the website and calls the API directly has no answer to show.

Each answer works once and for five minutes.
"""

from __future__ import annotations

from app.core.config import Settings
from app.core.exceptions import BadRequestError
from app.core.logging import get_logger

logger = get_logger(__name__)

__all__ = ["require_human"]

_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
_TIMEOUT_SECONDS = 10

_NOT_PASSED = "The human check did not go through. Please try it again."


def require_human(settings: Settings, token: str | None) -> None:
    """Stop the request unless Cloudflare confirms the answer of the box.

    Does nothing while TURNSTILE_SECRET_KEY is empty, as on a developer's
    computer and in the tests.

    Raises
    ------
    BadRequestError
        No answer, a wrong, old or used one, or Cloudflare cannot be reached
        (400). Letting people through in that last case would be a way in for
        robots.
    """
    if not settings.captcha_enabled:
        return
    if not token:
        raise BadRequestError(_NOT_PASSED)

    import httpx  # local import, as in the other services

    try:
        answer = httpx.post(
            _VERIFY_URL,
            data={"secret": settings.TURNSTILE_SECRET_KEY.strip(), "response": token},
            timeout=_TIMEOUT_SECONDS,
        ).json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.error("Human check: Cloudflare gave no usable answer (%s)", type(exc).__name__)
        raise BadRequestError(_NOT_PASSED) from None

    if answer.get("success") is not True:
        # "invalid-input-secret" here means the key on the server is wrong.
        logger.warning("Human check refused: %s", answer.get("error-codes"))
        raise BadRequestError(_NOT_PASSED)
