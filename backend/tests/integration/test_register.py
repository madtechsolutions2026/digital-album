"""Studios register themselves with a code sent to their email."""

import uuid

import pytest

from app.api.routes import register as reg
from app.services import mailer
from tests.integration.test_multi_studio import OWNER, app, client, login, make_event  # noqa: F401

pytestmark = pytest.mark.asyncio(loop_scope="module")


@pytest.fixture(autouse=True)
def mail(monkeypatch):
    """Collects emails instead of sending them, with fresh rate limits."""
    sent = []

    def fake(msg):
        sent.append(msg)
    monkeypatch.setenv("SMTP_USER", "test@example.com")
    monkeypatch.setenv("SMTP_PASSWORD", "abcd efgh")
    monkeypatch.setattr(mailer, "_send", fake)
    for name, args in {"codes_per_ip": (10, 3600), "codes_per_email": (5, 3600), "codes_per_day": (300, 86400),
                       "tries_per_ip": (40, 3600)}.items():
        monkeypatch.setattr(reg, name, reg.RateLimit(*args))
    return sent


def form(**kw):
    return {"studio_name": "Rosewood & Café Films", "name": "Asha", "email": f"s-{uuid.uuid4().hex[:8]}@example.com",
            "password": "long-password-1", "accept_terms": True, **kw}


def code_in(msg):
    return msg["Subject"].split()[0]


async def start(c, body):
    r = await c.post("/api/auth/register", json=body)
    assert r.status_code == 200, r.text
    return r.json()["data"]["token"]


async def test_register_verify_and_use(app, mail):  # noqa: F811
    async with client(app) as c:
        assert (await c.get("/api/auth/register")).json()["data"] == {"open": True, "trial_storage": "5 GB"}
        body = form()
        token = await start(c, body)
        assert mail[-1]["To"] == body["email"]
        # No account, and no sign-in, before the code
        assert (await c.post("/api/auth/login", json={"email": body["email"], "password": body["password"]})).status_code == 401
        r = await c.post("/api/auth/register/verify", json={"email": body["email"].upper(), "token": token, "code": f" {code_in(mail[-1])} "})
        assert r.status_code == 200, r.text
        assert r.json()["data"]["studio"]["slug"].startswith("rosewood-cafe-films")
        me = (await c.get("/api/studio/me")).json()["data"]
        assert me["studio"]["storage_limit_mb"] == 5120 and me["user"]["email"] == body["email"]
        await make_event(c, "First wedding")
        assert "New studio registered" in mail[-1]["Subject"]
        # A code works once
        r = await c.post("/api/auth/register/verify", json={"email": body["email"], "token": token, "code": "000000"})
        assert r.status_code == 400
    async with client(app) as c:
        await login(c, body["email"], body["password"])
        # Two studios with the same name get different links
        b2 = form()
        t2 = await start(c, b2)
        r = await c.post("/api/auth/register/verify", json={"email": b2["email"], "token": t2, "code": code_in(mail[-1])})
        assert r.json()["data"]["studio"]["slug"] != me["studio"]["slug"]


async def test_code_only_works_in_the_browser_that_asked(app, mail):  # noqa: F811
    async with client(app) as c:
        victim = form()
        mine = await start(c, victim)
        theirs = await start(c, form(email=victim["email"], password="attacker-password"))
        code = code_in(mail[-1])  # the newest code reaches the real owner of the email
        r = await c.post("/api/auth/register/verify", json={"email": victim["email"], "token": mine, "code": code})
        assert r.status_code == 400 and theirs != mine


async def test_wrong_codes_run_out(app, mail):  # noqa: F811
    async with client(app) as c:
        body = form()
        token = await start(c, body)
        right = code_in(mail[-1])
        wrong = "111111" if right != "111111" else "222222"
        for _ in range(reg.MAX_ATTEMPTS):
            assert (await c.post("/api/auth/register/verify", json={"email": body["email"], "token": token, "code": wrong})).status_code == 400
        assert (await c.post("/api/auth/register/verify", json={"email": body["email"], "token": token, "code": right})).status_code == 400


async def test_resend_waits_then_replaces_the_code(app, mail, monkeypatch):  # noqa: F811
    async with client(app) as c:
        body = form()
        token = await start(c, body)
        n = len(mail)
        assert (await c.post("/api/auth/register/resend", json={"email": body["email"], "token": token})).status_code == 200
        assert len(mail) == n  # too soon
        monkeypatch.setattr(reg, "RESEND_SECONDS", 0)
        await c.post("/api/auth/register/resend", json={"email": body["email"], "token": token})
        assert len(mail) == n + 1
        r = await c.post("/api/auth/register/verify", json={"email": body["email"], "token": token, "code": code_in(mail[-1])})
        assert r.status_code == 200, r.text


async def test_expired_code(app, mail, monkeypatch):  # noqa: F811
    monkeypatch.setattr(reg, "CODE_MINUTES", -1)
    async with client(app) as c:
        body = form()
        token = await start(c, body)
        r = await c.post("/api/auth/register/verify", json={"email": body["email"], "token": token, "code": code_in(mail[-1])})
        assert r.status_code == 400


async def test_known_email_is_not_revealed(app, mail):  # noqa: F811
    async with client(app) as c:
        new = await c.post("/api/auth/register", json=form())
        known = await c.post("/api/auth/register", json=form(email=OWNER[0]))
        assert known.status_code == new.status_code == 200
        assert known.json()["data"].keys() == new.json()["data"].keys()
        assert "already have" in mail[-1]["Subject"]


async def test_bad_forms_and_limits(app, mail, monkeypatch):  # noqa: F811
    async with client(app) as c:
        for bad in ({"email": "no-at.example.com"}, {"email": "a@b.com\nBcc: x@y.com"}, {"password": "short"},
                    {"accept_terms": False}, {"studio_name": "  "}):
            assert (await c.post("/api/auth/register", json=form(**bad))).status_code in (400, 422), bad
        assert not mail
        codes = [(await c.post("/api/auth/register", json=form())).status_code for _ in range(11)]
        assert codes == [200] * 10 + [429]
        monkeypatch.delenv("SMTP_PASSWORD")
        assert (await c.get("/api/auth/register")).json()["data"]["open"] is False
        assert (await c.post("/api/auth/register", json=form())).status_code == 503
