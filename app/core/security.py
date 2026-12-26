"""Security primitives: JWT access tokens and credential comparison.

Phase 2 scope
-------------
Access tokens only. No refresh tokens, no revocation list, no email
verification - those are deliberately out of scope.

Passwords are hashed with Argon2id, the current password-hashing
recommendation. The earlier phase stored plain text as a temporary shortcut;
now that credentials are written to a persistent database, that shortcut is
gone - plaintext at rest is the one mistake that cannot be undone after the
fact.
"""

from __future__ import annotations

import hmac
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Final

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import Settings, get_settings
from app.core.exceptions import AuthenticationError
from app.core.logging import get_logger

logger = get_logger(__name__)

__all__ = [
    "ALGORITHM",
    "TOKEN_TYPE_ACCESS",
    "create_access_token",
    "decode_access_token",
    "create_password_reset_code",
    "read_password_reset_code",
    "password_reset_code_is_valid",
    "hash_password",
    "verify_password",
    "needs_rehash",
    "access_token_expires_in_seconds",
]

#: Signing algorithm. Symmetric HS256 is appropriate while a single service
#: both issues and validates the tokens.
ALGORITHM: Final[str] = "HS256"

#: Values of the ``type`` claim. Validated on decode so that a token minted for
#: one purpose can never be replayed for another.
TOKEN_TYPE_ACCESS: Final[str] = "access"


# ---------------------------------------------------------------------------
# Passwords
# ---------------------------------------------------------------------------
#: Argon2id hasher using argon2-cffi's maintained defaults. The resulting hash
#: string embeds the algorithm, version and parameters, so tuning the cost
#: later does not invalidate existing hashes.
_password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    """Hash a password for storage.

    Returns an Argon2id hash (``$argon2id$v=19$...``), including a
    per-password random salt. Hashing the same password twice therefore
    produces different strings, which is why stored hashes must only ever be
    compared through :func:`verify_password`.
    """
    return _password_hasher.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Check a submitted password against a stored Argon2 hash.

    Returns ``False`` rather than raising on a mismatch or an unreadable hash,
    so a corrupt row cannot turn a failed login into a 500. Argon2's own
    verification is constant-time with respect to the hash.
    """
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except VerifyMismatchError:
        return False
    except (InvalidHashError, VerificationError):
        # The stored value is not a usable Argon2 hash - for example a row left
        # over from the earlier plaintext phase. Refuse the login and flag it;
        # that user needs a password reset.
        logger.warning("Stored password hash is unreadable or not Argon2")
        return False


def needs_rehash(password_hash: str) -> bool:
    """Whether a stored hash was made with outdated parameters.

    Lets a successful login transparently upgrade an old hash to the current
    cost settings.
    """
    try:
        return _password_hasher.check_needs_rehash(password_hash)
    except (InvalidHashError, VerificationError):
        return False


# ---------------------------------------------------------------------------
# Access tokens
# ---------------------------------------------------------------------------
def access_token_expires_in_seconds(settings: Settings | None = None) -> int:
    """Access-token lifetime in seconds, for the ``expires_in`` response field."""
    settings = settings or get_settings()
    return settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60


def create_access_token(
    user_id: int,
    *,
    settings: Settings | None = None,
    expires_delta: timedelta | None = None,
) -> str:
    """Mint a signed access token for ``user_id``.

    Claims
    ------
    ``sub``
        The user ID, as a string (the JWT spec requires a string subject).
    ``exp``
        Expiry, derived from ``ACCESS_TOKEN_EXPIRE_MINUTES``.
    ``iat``
        Issued-at, so a token's age is auditable.
    ``type``
        ``"access"`` - checked on decode.
    """
    settings = settings or get_settings()
    now = datetime.now(timezone.utc)
    lifetime = expires_delta or timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload: dict[str, Any] = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + lifetime,
        "type": TOKEN_TYPE_ACCESS,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str, *, settings: Settings | None = None) -> int:
    """Validate ``token`` and return the user ID it refers to.

    Rejects, with a generic 401 in every case:

    - a bad or missing signature
    - an expired token
    - a token whose ``type`` is not ``access``
    - a malformed or non-integer ``sub``

    The authoritative user record is always re-read from storage by the
    caller; a role claim is never trusted on its own.
    """
    settings = settings or get_settings()

    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[ALGORITHM],
            options={"require": ["exp", "sub"]},
        )
    except jwt.ExpiredSignatureError:
        logger.info("Rejected an expired access token")
        raise AuthenticationError("Token has expired.") from None
    except jwt.InvalidTokenError:
        # Covers bad signature, malformed structure, missing claims.
        # The token itself is never logged.
        logger.info("Rejected an invalid access token")
        raise AuthenticationError("Could not validate credentials.") from None

    if payload.get("type") != TOKEN_TYPE_ACCESS:
        logger.info("Rejected a token of type %r", payload.get("type"))
        raise AuthenticationError("Could not validate credentials.")

    subject = payload.get("sub")
    try:
        return int(subject)
    except (TypeError, ValueError):
        logger.info("Rejected a token with a non-numeric subject")
        raise AuthenticationError("Could not validate credentials.") from None


# ---------------------------------------------------------------------------
# Password-reset codes
# ---------------------------------------------------------------------------
# Short enough to type from an email: "7K3Q-9XPD-M2TW". There is no link in the
# email because Gmail takes one, in a message about passwords, for phishing.
#
# A code is the user id plus 40 bits of an HMAC over the id, the current
# password hash and the time. So nothing has to be stored, it stops working once
# the password changes, and guessing one takes about 10^11 requests.

#: Crockford's base 32: no I, L, O or U, so nothing looks like something else.
_CODE_ALPHABET: Final[str] = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
_CODE_LOOKALIKES = str.maketrans("ILO", "110", "- ")
#: The clock inside a code moves in steps of this many seconds.
_CODE_STEP_SECONDS: Final[int] = 600


def create_password_reset_code(
    user_id: int,
    password_hash: str,
    *,
    settings: Settings | None = None,
    age: timedelta = timedelta(0),
) -> str:
    """Make the code that lets ``user_id`` choose a new password.

    It works for ``PASSWORD_RESET_TOKEN_EXPIRE_MINUTES``, and up to ten minutes
    longer. ``age`` makes one as if that long ago.
    """
    settings = settings or get_settings()
    step = int(time.time() - age.total_seconds()) // _CODE_STEP_SECONDS
    signature = _code_hmac(settings, f"{user_id}:{password_hash}:{step}", bits=40)
    # The mask only keeps the id from showing as a row of zeros.
    number = (user_id ^ _code_hmac(settings, str(signature), bits=20)) << 40 | signature
    code = ""
    while number or len(code) < 12:
        number, digit = divmod(number, 32)
        code = _CODE_ALPHABET[digit] + code
    return "-".join(code[i : i + 4] for i in range(0, len(code), 4))


def read_password_reset_code(
    code: str, *, settings: Settings | None = None
) -> int | None:
    """The user id inside a code, or ``None`` when it is not shaped like one.

    This proves nothing yet: check it with :func:`password_reset_code_is_valid`.
    """
    settings = settings or get_settings()
    text = _clean_code(code)
    # 14 characters hold an id of 30 bits, which still fits the id column.
    if not 12 <= len(text) <= 14 or any(char not in _CODE_ALPHABET for char in text):
        return None
    number = 0
    for char in text:
        number = number * 32 + _CODE_ALPHABET.index(char)
    signature = number & ((1 << 40) - 1)
    return (number >> 40) ^ _code_hmac(settings, str(signature), bits=20)


def password_reset_code_is_valid(
    code: str, user_id: int, password_hash: str, *, settings: Settings | None = None
) -> bool:
    """True when the code is genuine, recent, and the password is still the same."""
    settings = settings or get_settings()
    minutes = settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES
    steps = -(-minutes * 60 // _CODE_STEP_SECONDS) + 1
    given = _clean_code(code).encode()
    return any(
        hmac.compare_digest(
            given,
            _clean_code(
                create_password_reset_code(
                    user_id,
                    password_hash,
                    settings=settings,
                    age=timedelta(seconds=step * _CODE_STEP_SECONDS),
                )
            ).encode(),
        )
        for step in range(steps)
    )


def _clean_code(code: str) -> str:
    return code.upper().translate(_CODE_LOOKALIKES)


def _code_hmac(settings: Settings, message: str, *, bits: int) -> int:
    digest = hmac.digest(
        settings.SECRET_KEY.encode(), f"password-reset:{message}".encode(), "sha256"
    )
    return int.from_bytes(digest, "big") >> (256 - bits)
