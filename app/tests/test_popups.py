"""Pop-ups on phones and computers while CivicWatch is closed."""

from __future__ import annotations

import base64
import json
from datetime import timedelta

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.enums import AlertSource, NotificationType, UserRole
from app.db.base import utcnow
from app.models.device import Device, PushKey
from app.models.notification import Notification
from app.services.emergency import emergency_service
from app.services.messages import notification_service, popup_service
from app.tests.test_emergency_alerts import _event

PUSH = "https://fcm.googleapis.com/fcm/send/abc"


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


class _Browser:
    """Stands in for a browser and the push service it listens to."""

    def __init__(self, monkeypatch, *, endpoint: str = PUSH) -> None:
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.auth = b"sixteen byte key"
        self.body = {
            "endpoint": endpoint,
            "p256dh": _b64(popup_service._point(self.key.public_key())),
            "auth": _b64(self.auth),
        }
        self.shown: list[dict] = []
        self.sent: list[httpx.Request] = []
        self.answer = 201
        monkeypatch.setattr(httpx, "post", self._post)

    def _post(self, url, *, content, headers, timeout):
        request = httpx.Request("POST", url, content=content, headers=headers)
        self.sent.append(request)
        if self.answer == 201:
            self.shown.append(json.loads(self.read(content)))
        return httpx.Response(self.answer, request=request)

    def read(self, body: bytes) -> bytes:
        """What the browser does with it (RFC 8291, section 3.4)."""
        salt, sender = body[:16], body[21:86]
        shared = self.key.exchange(
            ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), sender)
        )

        def derive(length, salt, info, secret):
            return HKDF(hashes.SHA256(), length, salt, info).derive(secret)

        ours = popup_service._point(self.key.public_key())
        secret = derive(32, self.auth, b"WebPush: info\0" + ours + sender, shared)
        key = derive(16, salt, b"Content-Encoding: aes128gcm\0", secret)
        nonce = derive(12, salt, b"Content-Encoding: nonce\0", secret)
        text = AESGCM(key).decrypt(nonce, body[86:], None)
        assert text.endswith(b"\x02")
        return text[:-1]


def _tell(db, user, kind=NotificationType.ANNOUNCEMENT, title="News", **more) -> Notification:
    notice = notification_service.create_notification(
        db, user_id=user.id, notification_type=kind, title=title, message="Something.\n\nMore."
    )
    for name, value in more.items():
        setattr(notice, name, value)
    db.commit()
    return notice


# ---------------------------------------------------------------------------
# Browsers
# ---------------------------------------------------------------------------
def test_the_encryption_matches_the_standard() -> None:
    """The worked example of RFC 8291, appendix A."""
    number = int.from_bytes(
        popup_service._decode("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big"
    )
    body = popup_service._encrypt(
        b"When I grow up, I want to be a watermelon",
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
        "BTBZMqHH6r4Tts7J_aSIgg",
        sender=ec.derive_private_key(number, ec.SECP256R1()),
        salt=popup_service._decode("DGv6ra1nlYgDCS1FRnbzlw"),
    )
    assert _b64(body) == (
        "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYL"
        "ocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyou"
        "BWLVWGNWQexSgSxsj_Qulcy4a-fN"
    )


def test_a_disaster_pops_up_in_the_browser(
    db, client, api_prefix, make_user, login, monkeypatch
) -> None:
    citizen = make_user(email="c@example.com")
    headers = login(citizen.email)
    browser = _Browser(monkeypatch)
    old = _tell(db, citizen, title="Old news")
    settings = get_settings().model_copy(update={"FRONTEND_BASE_URL": "https://civic.test"})

    key = client.get(f"{api_prefix}/devices/web-key", headers=headers).json()["public_key"]
    added = client.post(f"{api_prefix}/devices/web", headers=headers, json=browser.body)
    assert added.status_code == 200, added.text
    alert = emergency_service.handle_event(db, get_settings(), _event())

    assert popup_service.send_waiting(db, settings) == 1
    (shown,) = browser.shown  # nothing from before it was switched on
    assert shown["title"] == alert.title and shown["id"] > old.id
    assert shown["body"] == " ".join(alert.message.split())  # without the precautions
    assert shown["is_urgent"] is True and shown["url"] == "/citizen/emergency"

    # Signed with the key the browser was given, for this push service only.
    scheme, token, public = browser.sent[0].headers["authorization"].split()
    assert scheme == "vapid" and public == f"k={key}"
    point = popup_service._decode(key)
    claims = jwt.decode(
        token.removeprefix("t=").rstrip(","),
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), point),
        algorithms=["ES256"],
        audience="https://fcm.googleapis.com",
    )
    assert claims["sub"] == "https://civic.test"

    assert popup_service.send_waiting(db, settings) == 0
    assert len(browser.shown) == 1


def test_only_news_that_matters_pops_up(db, make_user, monkeypatch) -> None:
    worker = make_user(email="w@example.com", role=UserRole.WORKER)
    browser = _Browser(monkeypatch)
    popup_service.add_browser(db, worker, **browser.body)

    _tell(db, worker, NotificationType.STATUS_CHANGED, "A report")
    _tell(db, worker, title="Seen", is_read=True)
    _tell(db, worker, title="Yesterday", created_at=utcnow() - timedelta(days=1))
    assert popup_service.send_waiting(db, get_settings()) == 0

    for number in range(5):
        _tell(db, worker, NotificationType.SOS, f"Call {number}")
    popup_service.send_waiting(db, get_settings())
    # The newest three; the others are in the list.
    assert [item["title"] for item in browser.shown] == ["Call 2", "Call 3", "Call 4"]
    assert popup_service.send_waiting(db, get_settings()) == 0


def test_a_browser_belongs_to_whoever_signed_in_last(
    db, client, api_prefix, make_user, login, monkeypatch
) -> None:
    first, second = (make_user(email=f"{name}@example.com") for name in "ab")
    browser = _Browser(monkeypatch)
    for user in (first, second):
        headers = login(user.email)
        for _ in range(2):  # every sign-in says it again
            client.post(f"{api_prefix}/devices/web", headers=headers, json=browser.body)
    _tell(db, first, title="For the first")
    _tell(db, second, title="For the second")
    popup_service.send_waiting(db, get_settings())
    assert [item["title"] for item in browser.shown] == ["For the second"]

    remove = {"endpoint": PUSH}
    path = f"{api_prefix}/devices/web/remove"
    client.post(path, headers=login(first.email), json=remove)
    assert db.scalar(select(func.count(Device.id))) == 1  # not theirs
    client.post(path, headers=login(second.email), json=remove)
    assert db.scalar(select(func.count(Device.id))) == 0


@pytest.mark.parametrize(
    "wrong",
    [
        {"endpoint": "http://fcm.googleapis.com/fcm/send/abc"},
        {"endpoint": "https://169.254.169.254/latest"},
        {"endpoint": "https://fcm.googleapis.com.evil.test/x"},
        {"endpoint": "https://fcm.googleapis.com@evil.test/x"},
        {"endpoint": "https://fcm.googleapis.com:8443/x"},
        {"endpoint": "https://evilpush.apple.com/x"},
        {"p256dh": "A" * 87},
        {"auth": "A" * 30},
        {"auth": "not base64 at all!!!!!"},
    ],
)
def test_the_server_only_sends_to_push_services(
    client, api_prefix, auth_headers, monkeypatch, wrong
) -> None:
    body = _Browser(monkeypatch).body | wrong
    answer = client.post(f"{api_prefix}/devices/web", headers=auth_headers, json=body)
    assert answer.status_code == 400, answer.text


@pytest.mark.parametrize(
    "endpoint",
    [
        "https://updates.push.services.mozilla.com/wpush/v2/abc",
        "https://wns2-par02p.notify.windows.com/w/?token=abc",
        "https://web.push.apple.com/abc",
    ],
)
def test_every_common_browser_is_let_in(
    client, api_prefix, auth_headers, monkeypatch, endpoint
) -> None:
    body = _Browser(monkeypatch, endpoint=endpoint).body
    answer = client.post(f"{api_prefix}/devices/web", headers=auth_headers, json=body)
    assert answer.status_code == 200


def test_a_browser_that_wants_no_more_is_forgotten(db, make_user, monkeypatch) -> None:
    citizen = make_user(email="c@example.com")
    browser = _Browser(monkeypatch)
    popup_service.add_browser(db, citizen, **browser.body)
    _tell(db, citizen)
    browser.answer = 410
    popup_service.send_waiting(db, get_settings())
    assert db.scalar(select(func.count(Device.id))) == 0


def test_a_push_service_that_is_down_is_tried_again(db, make_user, monkeypatch) -> None:
    citizen = make_user(email="c@example.com")
    browser = _Browser(monkeypatch)
    popup_service.add_browser(db, citizen, **browser.body)
    _tell(db, citizen)
    browser.answer = 503
    for _ in range(3):
        assert popup_service.send_waiting(db, get_settings()) == 0
    assert len(browser.sent) == 1  # waits a little first

    def later() -> None:
        db.expire_all()
        db.scalars(select(Device)).one().retry_at = None
        db.commit()

    later()
    browser.answer = 201
    assert popup_service.send_waiting(db, get_settings()) == 1
    assert len(browser.shown) == 1

    _tell(db, citizen)
    browser.answer = 503
    for _ in range(popup_service._MAX_FAILURES - 1):
        popup_service.send_waiting(db, get_settings())
        later()
    popup_service.send_waiting(db, get_settings())
    db.expire_all()
    assert db.scalar(select(func.count(Device.id))) == 0


def test_there_is_one_key_for_good(client, api_prefix, auth_headers, db) -> None:
    path = f"{api_prefix}/devices/web-key"
    keys = {client.get(path, headers=auth_headers).json()["public_key"] for _ in range(3)}
    assert len(keys) == 1 and db.scalar(select(func.count(PushKey.id))) == 1
    assert client.get(path).status_code == 401


# ---------------------------------------------------------------------------
# Phones
# ---------------------------------------------------------------------------
def test_a_phone_asks_with_its_own_key(db, client, api_prefix, make_user, login) -> None:
    citizen = make_user(email="c@example.com")
    _tell(db, citizen, title="Old news")
    phone = client.post(f"{api_prefix}/devices/phone", headers=login(citizen.email)).json()
    news = f"{api_prefix}/devices/phone/news"
    key = {"X-Device-Key": phone["key"]}

    assert client.get(news, headers=key, params={"after": phone["latest_id"]}).json() == []
    alert = emergency_service.handle_event(
        db, get_settings(), _event(source=AlertSource.PRACTICE)
    )
    _tell(db, citizen, title="Clean-up day")
    first, second = client.get(
        news, headers=key, params={"after": phone["latest_id"]}
    ).json()
    assert (first["title"], first["is_urgent"]) == (alert.title, True)
    assert second == {
        "id": first["id"] + 1,
        "title": "Clean-up day",
        "body": "Something.",
        "is_urgent": False,
    }
    assert client.get(news, headers=key, params={"after": second["id"]}).json() == []

    # The key is worth nothing elsewhere, and is not kept as it is.
    assert db.scalar(select(Device.key_hash)) != phone["key"]
    bearer = {"Authorization": f"Bearer {phone['key']}"}
    assert client.get(f"{api_prefix}/auth/me", headers=bearer).status_code == 401

    citizen.is_active = False
    db.commit()
    assert client.get(news, headers=key).json() == []
    assert client.delete(f"{api_prefix}/devices/phone", headers=key).status_code == 200
    assert client.get(news, headers=key).status_code == 401


def test_an_unknown_phone_gets_nothing(client, api_prefix) -> None:
    news = f"{api_prefix}/devices/phone/news"
    assert client.get(news, headers={"X-Device-Key": "x" * 43}).status_code == 401
    assert client.get(news).status_code == 422
    assert client.post(f"{api_prefix}/devices/phone").status_code == 401


def test_an_account_keeps_its_newest_devices(db, make_user, monkeypatch) -> None:
    monkeypatch.setattr(popup_service, "_MAX_DEVICES", 3)
    shared, other = (make_user(email=f"{name}@example.com") for name in "ab")
    popup_service.add_phone(db, other)
    keys = [popup_service.add_phone(db, shared)[0] for _ in range(5)]
    assert db.scalar(select(func.count(Device.id))) == 4
    for key in keys[2:]:
        assert popup_service.news_for_phone(db, key, 0) == []


def test_a_long_text_is_cut(db, make_user) -> None:
    citizen = make_user(email="c@example.com")
    key, _ = popup_service.add_phone(db, citizen)
    _tell(db, citizen, message="word " * 200)
    (shown,) = popup_service.news_for_phone(db, key, 0)
    assert len(shown.body) <= 300 and shown.body.endswith("word…")
