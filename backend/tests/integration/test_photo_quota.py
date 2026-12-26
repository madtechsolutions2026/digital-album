"""
Photo counts, and the limits an event or chapter can still be given. Runs like test_multi_studio.py, against a real Postgres.
"""

import asyncio
import io

import pytest
from PIL import Image
from sqlalchemy import text

from tests.integration.test_multi_studio import OWNER, app, client, login, make_event, studios  # noqa: F401

pytestmark = pytest.mark.asyncio(loop_scope="module")


def photo(i=0) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (640, 480), (i % 255, 120, 80)).save(buf, "WEBP")
    return buf.getvalue()


async def upload(c, event_id, names, category=None):
    r = await c.post("/api/photos/upload-batch",
                     data={"event_id": str(event_id), **({"category": category} if category else {})},
                     files=[("files", (n, photo(i), "image/webp")) for i, n in enumerate(names)])
    assert r.status_code == 201, r.text
    return r.json()["data"]


async def quota(c, event_id):
    return (await c.get(f"/api/events/{event_id}/quota")).json()["data"]


async def set_limit(app, event_id, n):  # noqa: F811
    async with client(app) as owner:
        await login(owner, *OWNER)
        r = await owner.patch(f"/api/platform/events/{event_id}", json={"photo_limit": n})
        assert r.status_code == 200, r.text


async def event_with(c, chapters, name="Quota wedding"):
    ev = (await make_event(c, name))["event_id"]
    r = await c.patch(f"/api/events/{ev}", json={"categories": chapters})
    assert r.status_code == 200, r.text
    return ev


async def limits(c, ev, value):
    return await c.patch(f"/api/events/{ev}", json={"chapter_limits": value})


async def sign_in(c, studios, key="a"):  # noqa: F811
    s = studios[key]["login"]
    await login(c, s["email"], s["password"])


async def test_new_event_has_no_photo_limit(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi", "Wedding", "Wedding / Rituals"])
        d = await upload(c, ev, ["1.webp", "2.webp"], "Wedding / Rituals")
        assert d["quota"]["used"] == 2 and d["quota"]["left"] is None
        await upload(c, ev, ["1.webp"], "Wedding")
        await upload(c, ev, ["x.webp"])
        q = await quota(c, ev)
        assert (q["used"], q["limit"], q["no_chapter"]) == (4, 0, 1)
        assert [(x["name"], x["used"]) for x in q["chapters"]] == [("Haldi", 0), ("Wedding", 3)]
    async with client(app) as other:
        await sign_in(other, studios, "b")
        assert (await other.get(f"/api/events/{ev}/quota")).status_code == 404


async def test_studio_splits_photos_between_chapters(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi", "Wedding"])
        await set_limit(app, ev, 5000)
        r = await limits(c, ev, {"Haldi": 3000, "Wedding": 2500})
        assert r.status_code == 400 and "5,500" in r.json()["detail"]
        assert (await limits(c, ev, {"Nope": 5})).status_code == 400
        assert (await limits(c, ev, {"Haldi": 0})).status_code == 400
        assert (await limits(c, ev, {"Haldi": 3, "Wedding": None})).status_code == 200

        d = await upload(c, ev, [f"{i}.webp" for i in range(5)], "Haldi")
        assert [r["ok"] for r in d["results"]] == [True] * 3 + [False] * 2
        assert all(r["over_limit"] for r in d["results"][3:]) and "Haldi is full" in d["limit_message"]
        # Choosing the same photos again is not "over": they are already there
        d = await upload(c, ev, ["0.webp", "1.webp"], "Haldi")
        assert all(r.get("skipped") for r in d["results"])
        # Another chapter still takes photos
        d = await upload(c, ev, ["a.webp", "b.webp"], "Wedding")
        assert all(r["ok"] for r in d["results"])

        # Moving into a full chapter is refused; a limit can't go below what's there
        r = await c.post("/api/photos/bulk-category", json={"photo_ids": [d["results"][0]["photo_id"]], "category": "Haldi"})
        assert r.status_code == 409 and "Haldi has room for 0" in r.json()["detail"]
        assert (await limits(c, ev, {"Haldi": 2})).status_code == 400
        assert (await limits(c, ev, {"Haldi": 4})).status_code == 200
        r = await c.post("/api/photos/bulk-category", json={"photo_ids": [d["results"][0]["photo_id"]], "category": "Haldi"})
        assert r.status_code == 200
        assert (await quota(c, ev))["chapters"][0] .items() >= {"name": "Haldi", "used": 4, "limit": 4, "left": 0}.items()


async def test_event_limit_and_deleting_frees_places(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi"])
        await set_limit(app, ev, 3)
        d = await upload(c, ev, [f"{i}.webp" for i in range(4)], "Haldi")
        assert sum(r["ok"] for r in d["results"]) == 3 and "reached its 3 photos" in d["limit_message"]
        r = await c.post("/api/photos/upload", data={"event_id": str(ev), "skip_face_detection": "true"},
                         files={"file": ("z.webp", photo(), "image/webp")})
        assert r.status_code == 413
        await c.post("/api/photos/bulk-delete", json={"photo_ids": [d["results"][0]["photo_id"]]})
        assert (await quota(c, ev))["left"] == 1
        d = await upload(c, ev, ["new.webp"], "Haldi")
        assert d["results"][0]["ok"]
        # Only the owner can add photos
        assert (await c.patch(f"/api/platform/events/{ev}", json={"photo_limit": 0})).status_code == 403
        await set_limit(app, ev, 0)
        assert (await quota(c, ev))["left"] is None


async def test_many_uploads_at_once_never_pass_the_limit(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi", "Wedding"])
        await set_limit(app, ev, 47)
        await limits(c, ev, {"Haldi": 30})
        jobs = [upload(c, ev, [f"{b}-{i}.webp" for i in range(10)], "Haldi" if b % 2 else "Wedding") for b in range(12)]
        await asyncio.gather(*jobs)
        q = await quota(c, ev)
        assert q["used"] == 47 and q["chapters"][0]["used"] <= 30


async def test_rename_and_remove_keep_limits_right(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi", "Mehendi", "Wedding"])
        await limits(c, ev, {"Haldi": 100, "Mehendi": 200})

        async def rename(a, b):
            r = await c.post(f"/api/events/{ev}/categories/rename", json={"from_name": a, "to_name": b})
            assert r.status_code == 200, r.text
            return {x["name"]: x["limit"] for x in (await quota(c, ev))["chapters"]}

        assert await rename("Haldi", "Pasupu") == {"Pasupu": 100, "Mehendi": 200, "Wedding": None}
        assert await rename("Pasupu", "Mehendi") == {"Mehendi": 300, "Wedding": None}
        assert await rename("Mehendi", None) == {"Wedding": None}
        assert (await quota(c, ev))["planned"] == 0


async def test_drive_import_stops_at_the_limit(app, studios, monkeypatch):  # noqa: F811
    from types import SimpleNamespace
    from app.api.routes import drive
    from app.services.job_store import job_store
    import app.tasks.face_processing as faces

    async def no_scan(*a, **k):
        return None
    monkeypatch.setattr(faces, "process_faces_background", no_scan)

    class FakeDrive:
        async def preview_1920(self, f):
            return photo(3)

        async def close(self):
            pass

    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi", "Wedding"])
        await set_limit(app, ev, 12)
        await limits(c, ev, {"Haldi": 5})
        files = lambda p: [SimpleNamespace(name=f"{p}{i}.jpg", size=1000, file_id=f"{p}{i}") for i in range(10)]  # noqa: E731
        plan = SimpleNamespace(total=20, chapters={"haldi": files("h"), "Wedding": files("w")})
        job_store.create("quota-job")
        await drive._run_import("quota-job", ev, studios["a"]["studio_id"], FakeDrive(), plan)
        job = job_store.get("quota-job")
        q = await quota(c, ev)
        assert job["status"] == "completed", job
        assert [(x["name"], x["used"]) for x in q["chapters"]] == [("Haldi", 5), ("Wedding", 7)]
        p = job["progress"]
        assert (p["added"], p["over_limit"], p["failed"], p["done"]) == (12, 8, 0, 20)
        assert "limit_message" in p
