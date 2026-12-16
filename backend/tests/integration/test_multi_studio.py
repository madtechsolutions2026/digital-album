"""
Mad Album multi-studio isolation tests.

Runs the real app against a real Postgres (set DATABASE_URL). Two studios
must never see or change each other's events or photos, the owner panel is
owner-only, and paused studios are locked out while their albums stay up.

    DATABASE_URL=postgresql+asyncpg://... PLATFORM_OWNER_EMAIL=... \
    PLATFORM_OWNER_PASSWORD=... python -m pytest tests/integration -q
"""

import io
import os

import httpx
import pytest
import pytest_asyncio
from PIL import Image

pytestmark = pytest.mark.asyncio(loop_scope="module")

OWNER = (os.environ.get("PLATFORM_OWNER_EMAIL", "owner@madtech.test"), os.environ.get("PLATFORM_OWNER_PASSWORD", "owner-password-123"))


@pytest_asyncio.fixture(scope="module", loop_scope="module")
async def app():
    os.environ.setdefault("PLATFORM_OWNER_EMAIL", OWNER[0])
    os.environ.setdefault("PLATFORM_OWNER_PASSWORD", OWNER[1])
    from app.main import app as fastapi_app
    async with fastapi_app.router.lifespan_context(fastapi_app):
        yield fastapi_app


def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


async def login(c, email, password):
    r = await c.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["data"]


@pytest_asyncio.fixture(scope="module", loop_scope="module")
async def studios(app):
    """Owner creates two studios; returns their logins."""
    import uuid
    tag = uuid.uuid4().hex[:6]
    async with client(app) as owner:
        await login(owner, *OWNER)
        out = {}
        for key in ("a", "b"):
            r = await owner.post("/api/platform/studios", json={
                "name": f"Studio {key.upper()} {tag}", "slug": f"studio-{key}-{tag}",
                "email": f"{key}-{tag}@example.com", "storage_limit_mb": 1,
            })
            assert r.status_code == 201, r.text
            out[key] = r.json()["data"]
        return out


async def make_event(c, name):
    r = await c.post("/api/events", json={"name": name, "event_date": "2026-12-20"})
    assert r.status_code == 201, r.text
    return r.json()["data"]


def tiny_jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (640, 480), (200, 120, 80)).save(buf, "JPEG")
    return buf.getvalue()


async def test_anonymous_is_locked_out(app):
    async with client(app) as c:
        for m, p in [("GET", "/api/events"), ("POST", "/api/events"), ("GET", "/api/studio/me"),
                     ("GET", "/api/platform/studios"), ("POST", "/api/photos/bulk-delete"), ("GET", "/docs")]:
            r = await c.request(m, p)
            assert r.status_code in (401, 303), (m, p, r.status_code)
        r = await c.get("/admin")
        assert r.status_code == 303 and r.headers["location"] == "/login"


async def test_studios_are_isolated(app, studios):
    a, b = studios["a"], studios["b"]
    async with client(app) as ca, client(app) as cb:
        await login(ca, a["login"]["email"], a["login"]["password"])
        await login(cb, b["login"]["email"], b["login"]["password"])

        ev_a = await make_event(ca, "A wedding")
        ev_b = await make_event(cb, "B wedding")

        names_a = [e["name"] for e in (await ca.get("/api/events")).json()["data"]["events"]]
        names_b = [e["name"] for e in (await cb.get("/api/events")).json()["data"]["events"]]
        assert names_a == ["A wedding"] and names_b == ["B wedding"]

        aid = ev_a["event_id"]
        # B cannot read, change, scan, list, upload into or delete A's event
        assert (await cb.get(f"/api/events/{aid}")).status_code == 404
        assert (await cb.patch(f"/api/events/{aid}", json={"name": "hacked"})).status_code == 404
        assert (await cb.get(f"/api/events/{aid}/photos")).status_code == 404
        assert (await cb.get(f"/api/events/{aid}/folders")).status_code == 404
        assert (await cb.get(f"/api/events/{aid}/face-status")).status_code == 404
        assert (await cb.post(f"/api/events/{aid}/process-faces")).status_code == 404
        assert (await cb.post(f"/api/events/{aid}/categories/rename", json={"from_name": "x", "to_name": "y"})).status_code == 404
        assert (await cb.delete(f"/api/events/{aid}")).status_code == 404
        r = await cb.post("/api/photos/upload", data={"event_id": str(aid), "skip_face_detection": "true"},
                          files={"file": ("x.jpg", tiny_jpeg(), "image/jpeg")})
        assert r.status_code == 404, r.text

        # A uploads a photo; B cannot move, cover or delete it
        r = await ca.post("/api/photos/upload", data={"event_id": str(aid), "skip_face_detection": "true"},
                          files={"file": ("x.jpg", tiny_jpeg(), "image/jpeg")})
        assert r.status_code == 201, r.text
        pid = r.json()["data"]["photo_id"]
        assert (await cb.post("/api/photos/bulk-category", json={"photo_ids": [pid], "category": "Haldi"})).json()["data"]["updated"] == 0
        assert (await cb.post(f"/api/photos/{pid}/chapter-cover")).status_code == 404
        assert (await cb.post("/api/photos/bulk-delete", json={"photo_ids": [pid]})).json()["data"]["deleted"] == 0
        assert len((await ca.get(f"/api/events/{aid}/photos")).json()["data"]["photos"]) == 1

        # A's own event is intact after B's attempts
        assert (await ca.get(f"/api/events/{aid}")).json()["data"]["name"] == "A wedding"

        # Studios cannot use the owner panel
        assert (await ca.get("/api/platform/studios")).status_code == 403


async def test_album_carries_its_studio_branding(app, studios):
    a = studios["a"]
    async with client(app) as ca:
        await login(ca, a["login"]["email"], a["login"]["password"])
        await ca.patch("/api/studio/branding", json={
            "name": "Studio A Films", "theme": {"ink": "#102030", "accent": "#aa3355", "paper": "#ffffff"},
            "contact": {"website": "studioa.example.com", "instagram": "@studioa"},
        })
        ev = await make_event(ca, "Branded wedding")
    async with client(app) as guest:
        r = await guest.get(f"/api/gallery/link/{ev['share_slug']}")
        assert r.status_code == 200
        studio = r.json()["data"]["studio"]
        assert studio["name"] == "Studio A Films" and studio["slug"] == a["slug"]
        assert studio["theme"]["accent"] == "#aa3355"
        assert studio["contact"]["website"] == "https://studioa.example.com"
        assert studio["contact"]["instagram"] == "studioa"


async def test_storage_limit(app, studios):
    a = studios["a"]
    async with client(app) as ca:
        await login(ca, a["login"]["email"], a["login"]["password"])
        ev = await make_event(ca, "Big wedding")
        big = io.BytesIO()
        Image.effect_noise((1400, 1000), 100).convert("RGB").save(big, "PNG")  # well over 1 MB
        r = await ca.post("/api/photos/upload", data={"event_id": str(ev["event_id"]), "skip_face_detection": "true"},
                          files={"file": ("big.png", big.getvalue(), "image/png")})
        assert r.status_code == 413, r.text


async def test_pause_locks_studio_but_keeps_albums(app, studios):
    b = studios["b"]
    async with client(app) as cb:
        await login(cb, b["login"]["email"], b["login"]["password"])
        ev = await make_event(cb, "Paused studio wedding")
        async with client(app) as owner:
            await login(owner, *OWNER)
            assert (await owner.patch(f"/api/platform/studios/{b['studio_id']}", json={"status": "paused"})).status_code == 200
            # Existing session is refused, and a fresh sign-in too
            assert (await cb.get("/api/events")).status_code == 403
            r = await cb.post("/api/auth/login", json={"email": b["login"]["email"], "password": b["login"]["password"]})
            assert r.status_code == 403
            # Couples can still open the album
            async with client(app) as guest:
                assert (await guest.get(f"/api/gallery/link/{ev['share_slug']}")).status_code == 200
            await owner.patch(f"/api/platform/studios/{b['studio_id']}", json={"status": "active"})
            # Reset password signs old sessions out
            r = await owner.post(f"/api/platform/studios/{b['studio_id']}/reset-password")
            new_pw = r.json()["data"]["password"]
        assert (await cb.get("/api/events")).status_code == 401
        await login(cb, b["login"]["email"], new_pw)
        assert (await cb.get("/api/events")).status_code == 200


async def test_login_rules(app, studios):
    async with client(app) as c:
        r = await c.post("/api/auth/login", json={"email": "nobody@example.com", "password": "x"})
        assert r.status_code == 401
        r = await c.post("/api/auth/login", json={"email": studios["a"]["login"]["email"].upper(), "password": "wrong"})
        assert r.status_code == 401
        me = await c.get("/api/auth/me")
        assert me.json()["data"] is None
    async with client(app) as owner:
        await login(owner, *OWNER)
        # Reserved and duplicate studio link names are refused
        r = await owner.post("/api/platform/studios", json={"name": "Admin studio", "slug": "admin", "email": "x@example.com"})
        assert r.status_code == 422
        r = await owner.post("/api/platform/studios", json={"name": "Dup studio", "slug": studios["a"]["slug"], "email": "y@example.com"})
        assert r.status_code == 409
