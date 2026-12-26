"""Plan storage counts the size of the camera files, not the small copies kept."""

import asyncio

import pytest

from tests.integration.test_multi_studio import OWNER, app, client, login, make_event, studios  # noqa: F401
from tests.integration.test_photo_quota import event_with, photo, quota, sign_in

pytestmark = pytest.mark.asyncio(loop_scope="module")
MB = 1024 * 1024


async def send(c, ev, sizes, category=None, tag="p"):
    names = [f"{tag}{i}.webp" for i in range(len(sizes))]
    r = await c.post("/api/photos/upload-batch",
                     data={"event_id": str(ev), "original_sizes": ",".join(map(str, sizes)),
                           **({"category": category} if category else {})},
                     files=[("files", (n, photo(i), "image/webp")) for i, n in enumerate(names)])
    assert r.status_code == 201, r.text
    return r.json()["data"]


async def set_plan(app, studio_id, mb):  # noqa: F811
    async with client(app) as owner:
        await login(owner, *OWNER)
        r = await owner.patch(f"/api/platform/studios/{studio_id}", json={"storage_limit_mb": mb})
        assert r.status_code == 200, r.text
        return r.json()["data"]


async def test_storage_is_shared_by_events_and_freed_by_deleting(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios)
        await set_plan(app, studios["a"]["studio_id"], 100)
        one = await event_with(c, ["Haldi", "Wedding"])
        two = await event_with(c, ["Haldi"], "Second wedding")
        d = await send(c, one, [20 * MB, 20 * MB], "Wedding / Rituals")
        s = d["quota"]["storage"]
        assert (s["used"], s["limit"], s["left"], s["event"]) == (40 * MB, 100 * MB, 60 * MB, 40 * MB)
        assert {x["name"]: x["bytes"] for x in d["quota"]["chapters"]} == {"Haldi": 0, "Wedding": 40 * MB}

        # Another event shares the plan; only what fits goes in
        d = await send(c, two, [30 * MB, 30 * MB, 1 * MB], "Haldi")
        assert [r["ok"] for r in d["results"]] == [True, True, False]
        assert d["results"][2]["over_limit"] and "100 MB of storage is full" in d["limit_message"]
        q = (await quota(c, two))["storage"]
        assert (q["left"], q["event"]) == (0, 60 * MB)

        await c.post("/api/photos/bulk-delete", json={"photo_ids": [d["results"][0]["photo_id"]]})
        assert (await quota(c, two))["storage"]["left"] == 30 * MB

        # The studio page and the owner panel agree; the owner also sees real disk use
        me = (await c.get("/api/studio/me")).json()["data"]
        assert me["usage"]["bytes"] == 70 * MB
        row = await set_plan(app, studios["a"]["studio_id"], 0)
        assert row["usage"]["bytes"] == 70 * MB and row["usage"]["disk_bytes"] < MB
        assert (await quota(c, two))["storage"]["left"] is None


async def test_uploads_at_the_same_time_never_pass_the_plan(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios, "b")
        await set_plan(app, studios["b"]["studio_id"], 100)
        ev = await event_with(c, ["Haldi"])
        await asyncio.gather(*(send(c, ev, [5 * MB] * 5, "Haldi", f"b{b}-") for b in range(10)))
        assert (await quota(c, ev))["storage"]["used"] == 100 * MB


async def test_a_size_that_is_missing_or_too_small_counts_as_stored(app, studios):  # noqa: F811
    async with client(app) as c:
        await sign_in(c, studios, "b")
        await set_plan(app, studios["b"]["studio_id"], 0)
        ev = await event_with(c, ["Haldi"])
        d = await send(c, ev, [1], "Haldi")
        assert d["quota"]["storage"]["event"] == len(photo(0))
        r = await c.post("/api/photos/upload-batch", data={"event_id": str(ev), "category": "Haldi", "original_sizes": "9,x"},
                         files=[("files", ("n.webp", photo(1), "image/webp"))])
        assert r.json()["data"]["quota"]["storage"]["event"] == len(photo(0)) + len(photo(1))


async def test_uploads_stop_before_the_server_disk_is_full(app, studios, monkeypatch):  # noqa: F811
    from app.api.routes import photos
    monkeypatch.setattr(photos, "server_disk_low", lambda: True)
    async with client(app) as c:
        await sign_in(c, studios, "b")
        ev = (await make_event(c, "Full disk"))["event_id"]
        r = await c.post("/api/photos/upload-batch", data={"event_id": str(ev)},
                         files=[("files", ("n.webp", photo(), "image/webp"))])
        assert r.status_code == 507


async def test_drive_import_counts_original_sizes(app, studios, monkeypatch):  # noqa: F811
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
        sid = studios["a"]["studio_id"]
        ev = await event_with(c, ["Haldi"], "Drive wedding")
        used = (await quota(c, ev))["storage"]["used"]
        await set_plan(app, sid, used // MB + 50)
        plan = SimpleNamespace(total=8, chapters={"Haldi": [
            SimpleNamespace(name=f"d{i}.jpg", size=10 * MB, file_id=f"d{i}") for i in range(8)]})
        job_store.create("plan-job")
        await drive._run_import("plan-job", ev, sid, FakeDrive(), plan)
        job = job_store.get("plan-job")
        assert job["status"] == "failed" and "of storage is full" in job["error"], job
        assert (await quota(c, ev))["storage"]["event"] == 50 * MB
