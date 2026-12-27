"""Pop-ups on phones and computers, also while CivicWatch is closed.

Alerts, calls for help and announcements pop up. News about reports only waits
under the bell.

A browser is sent to through its own push service (Web Push, RFC 8030). The
text is encrypted for that one browser (RFC 8291), so the service in between
cannot read it, and signed with a key this server makes for itself (RFC 8292).
The Android app asks for news with a key of its own (:func:`news_for_phone`).
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
import os
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from datetime import timedelta
from itertools import groupby
from urllib.parse import urlsplit

import jwt
from cryptography.exceptions import UnsupportedAlgorithm
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.enums import NotificationType, UserRole
from app.core.exceptions import AuthenticationError, BadRequestError
from app.core.logging import get_logger
from app.db.base import utcnow
from app.models.device import Device, PushKey
from app.models.notification import Notification
from app.models.user import User

logger = get_logger(__name__)

__all__ = [
    "Popup",
    "add_browser",
    "add_phone",
    "news_for_phone",
    "public_key",
    "remove_browser",
    "remove_phone",
    "send_waiting",
]

_POPS_UP = (
    NotificationType.EMERGENCY_ALERT,
    NotificationType.SOS,
    NotificationType.ANNOUNCEMENT,
)
_URGENT = (NotificationType.EMERGENCY_ALERT, NotificationType.SOS)

#: Older news is no news: a phone that was off for a day shows none of it.
_FRESH = timedelta(hours=6)
#: More at once would only push each other off the screen.
_AT_ONCE = 3
_MAX_TEXT = 300
#: Per account, the newest ones. Every visitor shares the demo accounts.
_MAX_DEVICES = 20
_MAX_FAILURES = 8

#: The server only ever sends to these, whatever address a browser hands in.
_PUSH_SERVICES = (
    "fcm.googleapis.com",
    "updates.push.services.mozilla.com",
    "web.push.apple.com",
)
_PUSH_SERVICE_ENDINGS = (
    ".push.services.mozilla.com",
    ".notify.windows.com",
    ".push.apple.com",
)


@dataclass(frozen=True, slots=True)
class Popup:
    """What a phone or browser shows."""

    id: int
    title: str
    body: str
    is_urgent: bool


# ---------------------------------------------------------------------------
# Which news
# ---------------------------------------------------------------------------
def _fresh_news() -> tuple:
    return (
        Notification.notification_type.in_(_POPS_UP),
        Notification.is_read.is_(False),
        Notification.created_at > utcnow() - _FRESH,
        User.is_active.is_(True),
    )


def _popup(notice: Notification) -> Popup:
    """The short form of a notification that fits in a pop-up."""
    # An alert brings its precautions along after an empty line.
    text = " ".join(notice.message.partition("\n\n")[0].split())
    if len(text) > _MAX_TEXT:
        text = text[: _MAX_TEXT - 1].rstrip() + "…"
    return Popup(
        id=notice.id,
        title=notice.title,
        body=text,
        is_urgent=notice.notification_type in _URGENT,
    )


def _newest_id(db: Session) -> int:
    return db.scalar(select(func.max(Notification.id))) or 0


# ---------------------------------------------------------------------------
# Phones: they ask
# ---------------------------------------------------------------------------
def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def add_phone(db: Session, user: User) -> tuple[str, int]:
    """A key for this phone, and the newest notice it need not show. Commits."""
    key = secrets.token_urlsafe(32)
    db.add(Device(user_id=user.id, key_hash=_hash(key)))
    _drop_oldest(db, user)
    db.commit()
    return key, _newest_id(db)


def remove_phone(db: Session, key: str) -> None:
    """Commits."""
    db.execute(delete(Device).where(Device.key_hash == _hash(key)))
    db.commit()


def news_for_phone(db: Session, key: str, after: int) -> list[Popup]:
    """What came after notice ``after``, oldest first."""
    user_id = db.scalar(select(Device.user_id).where(Device.key_hash == _hash(key)))
    if user_id is None:
        raise AuthenticationError("This phone is not known here any more.")
    newest = db.scalars(
        select(Notification)
        .join(User, User.id == Notification.user_id)
        .where(Notification.user_id == user_id, Notification.id > after, *_fresh_news())
        .order_by(Notification.id.desc())
        .limit(_AT_ONCE)
    ).all()
    return [_popup(notice) for notice in reversed(newest)]


# ---------------------------------------------------------------------------
# Browsers: they are sent to
# ---------------------------------------------------------------------------
def _decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def _is_push_service(endpoint: str) -> bool:
    """Whether this really is the address of a browser maker's push service. The
    server sends requests there, so nobody may name an address of their own.
    """
    try:
        url = urlsplit(endpoint)
        port = url.port
    except ValueError:
        return False
    host = url.hostname or ""
    return (
        url.scheme == "https"
        and port in (None, 443)
        and url.username is None
        and (host in _PUSH_SERVICES or host.endswith(_PUSH_SERVICE_ENDINGS))
    )


def add_browser(db: Session, user: User, *, endpoint: str, p256dh: str, auth: str) -> None:
    """Send this browser the pop-ups of ``user`` from now on. Commits."""
    try:
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), _decode(p256dh))
        keys_fit = len(_decode(auth)) == 16
    except (ValueError, binascii.Error, UnsupportedAlgorithm):
        keys_fit = False
    if not keys_fit or not _is_push_service(endpoint):
        raise BadRequestError("This browser's pop-up address is not usable.")

    device = db.scalar(select(Device).where(Device.endpoint == endpoint))
    if device is None:
        device = Device(endpoint=endpoint, last_notification_id=_newest_id(db))
        db.add(device)
    elif device.user_id != user.id:
        # Somebody else signed in on this browser.
        device.last_notification_id = _newest_id(db)
    device.user_id = user.id
    device.p256dh, device.auth = p256dh, auth
    device.failures, device.retry_at = 0, None
    try:
        db.flush()
        _drop_oldest(db, user)
        db.commit()
    except IntegrityError:
        # The same browser asked twice at once; the other one is in.
        db.rollback()


def remove_browser(db: Session, user: User, endpoint: str) -> None:
    """Commits."""
    db.execute(
        delete(Device).where(Device.endpoint == endpoint, Device.user_id == user.id)
    )
    db.commit()


def _drop_oldest(db: Session, user: User) -> None:
    db.flush()
    newest = select(Device.id).where(Device.user_id == user.id)
    keep = db.scalars(newest.order_by(Device.id.desc()).limit(_MAX_DEVICES)).all()
    db.execute(delete(Device).where(Device.user_id == user.id, Device.id.not_in(keep)))


# ---------------------------------------------------------------------------
# This server's key
# ---------------------------------------------------------------------------
def _signing_key(db: Session) -> ec.EllipticCurvePrivateKey:
    """The key that proves pop-ups come from this server. Made once, then kept."""
    row = db.get(PushKey, 1)
    if row is None:
        pem = ec.generate_private_key(ec.SECP256R1()).private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        db.add(PushKey(id=1, private_key=pem.decode()))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # another server was a moment faster
        row = db.get_one(PushKey, 1)
    key = serialization.load_pem_private_key(row.private_key.encode(), password=None)
    assert isinstance(key, ec.EllipticCurvePrivateKey)
    return key


def _point(key: ec.EllipticCurvePublicKey) -> bytes:
    return key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )


def public_key(db: Session) -> str:
    """What a browser needs to accept pop-ups from here. May commit."""
    return _encode(_point(_signing_key(db).public_key()))


def _authorization(key: ec.EllipticCurvePrivateKey, endpoint: str, website: str) -> str:
    """The signed line a push service wants to see with every pop-up."""
    url = urlsplit(endpoint)
    token = jwt.encode(
        {
            "aud": f"{url.scheme}://{url.netloc}",
            "exp": int(time.time()) + 12 * 3600,
            "sub": website,
        },
        key,
        algorithm="ES256",
    )
    return f"vapid t={token}, k={_encode(_point(key.public_key()))}"


# ---------------------------------------------------------------------------
# Encryption (RFC 8291, with the content coding of RFC 8188)
# ---------------------------------------------------------------------------
def _derive(length: int, *, salt: bytes, info: bytes, secret: bytes) -> bytes:
    return HKDF(algorithm=hashes.SHA256(), length=length, salt=salt, info=info).derive(secret)


def _encrypt(
    text: bytes,
    p256dh: str,
    auth: str,
    *,
    sender: ec.EllipticCurvePrivateKey | None = None,
    salt: bytes | None = None,
) -> bytes:
    """``text`` as only that browser can read it. The last two are for tests."""
    sender = sender or ec.generate_private_key(ec.SECP256R1())
    salt = salt or os.urandom(16)
    theirs = _decode(p256dh)
    ours = _point(sender.public_key())
    shared = sender.exchange(
        ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), theirs)
    )
    secret = _derive(
        32, salt=_decode(auth), info=b"WebPush: info\0" + theirs + ours, secret=shared
    )
    key = _derive(16, salt=salt, info=b"Content-Encoding: aes128gcm\0", secret=secret)
    nonce = _derive(12, salt=salt, info=b"Content-Encoding: nonce\0", secret=secret)
    header = salt + (4096).to_bytes(4, "big") + bytes([len(ours)]) + ours
    # 0x02 marks the last (here: the only) record.
    return header + AESGCM(key).encrypt(nonce, text + b"\x02", None)


# ---------------------------------------------------------------------------
# Sending
# ---------------------------------------------------------------------------
@dataclass(frozen=True, slots=True)
class _Parcel:
    """Everything a thread needs, without touching the database."""

    device_id: int
    endpoint: str
    p256dh: str
    auth: str
    pages: tuple[bytes, ...]


def _page(role: UserRole, notice: Notification) -> str:
    """The page of the website a click opens."""
    urgent = notice.notification_type in _URGENT
    return f"/{UserRole(role).value}/{'emergency' if urgent else 'notifications'}"


def _deliver(parcel: _Parcel, key: ec.EllipticCurvePrivateKey, website: str) -> str:
    """``sent``, ``gone`` (the browser wants no more) or ``failed``."""
    import httpx  # local import, as in the AI services

    for page in parcel.pages:
        try:
            response = httpx.post(
                parcel.endpoint,
                content=_encrypt(page, parcel.p256dh, parcel.auth),
                headers={
                    "Authorization": _authorization(key, parcel.endpoint, website),
                    "Content-Encoding": "aes128gcm",
                    "Content-Type": "application/octet-stream",
                    "TTL": str(int(_FRESH.total_seconds())),
                    "Urgency": "high",
                },
                timeout=15,
            )
        except httpx.HTTPError as exc:
            logger.warning("Pop-up for device id=%s: %s", parcel.device_id, type(exc).__name__)
            return "failed"
        if response.status_code in (404, 410):
            return "gone"
        if not response.is_success:
            logger.warning(
                "Pop-up for device id=%s: answer %s", parcel.device_id, response.status_code
            )
            return "failed"
    return "sent"


def send_waiting(db: Session, settings: Settings) -> int:
    """Send every browser the news it has not had. Returns how many got some."""
    now = utcnow()
    waiting = db.execute(
        select(Device, Notification, User.role)
        .join(User, User.id == Device.user_id)
        .join(Notification, Notification.user_id == Device.user_id)
        .where(
            Device.endpoint.is_not(None),
            or_(Device.retry_at.is_(None), Device.retry_at <= now),
            Notification.id > Device.last_notification_id,
            *_fresh_news(),
        )
        .order_by(Device.id, Notification.id)
    ).all()
    if not waiting:
        return 0

    parcels, had = [], {}
    for device, rows in groupby(waiting, key=lambda row: row[0]):
        latest = list(rows)[-_AT_ONCE:]
        had[device.id] = (latest[-1][1].id, device.failures)
        parcels.append(
            _Parcel(
                device_id=device.id,
                endpoint=device.endpoint,
                p256dh=device.p256dh,
                auth=device.auth,
                pages=tuple(
                    json.dumps(
                        {**asdict(_popup(notice)), "url": _page(role, notice)},
                        ensure_ascii=False,
                    ).encode()
                    for _, notice, role in latest
                ),
            )
        )

    website = settings.FRONTEND_BASE_URL
    if not website.startswith("https://"):
        website = "mailto:nobody@example.com"  # on a computer of one's own
    key = _signing_key(db)
    db.commit()  # give the connection back while the push services take their time
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda parcel: _deliver(parcel, key, website), parcels))

    for parcel, result in zip(parcels, results, strict=True):
        # Plain statements: the device may have been removed in the meantime.
        this = Device.id == parcel.device_id
        newest, failures = had[parcel.device_id]
        failures += 1
        if result == "sent":
            db.execute(
                update(Device)
                .where(this)
                .values(last_notification_id=newest, failures=0, retry_at=None)
            )
        elif result == "gone" or failures >= _MAX_FAILURES:
            db.execute(delete(Device).where(this))
        else:
            wait = timedelta(seconds=15 * 2**failures)
            db.execute(
                update(Device).where(this).values(failures=failures, retry_at=now + wait)
            )
    db.commit()
    return results.count("sent")
