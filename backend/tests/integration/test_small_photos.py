"""Small copies of locally stored photos (app/services/small_photos.py)."""

import io
from pathlib import Path

import pytest
from PIL import Image

from tests.integration.test_multi_studio import app, client, studios  # noqa: F401
from tests.integration.test_photo_quota import event_with, sign_in

pytestmark = pytest.mark.asyncio(loop_scope="module")


def big(w=1920, h=1280) -> bytes:
    buf = io.BytesIO()
    Image.effect_noise((w, h), 40).convert("RGB").save(buf, "WEBP", quality=60)
    return buf.getvalue()


async def test_small_copy_is_made_served_and_deleted(app, studios):  # noqa: F811
    from app.services.file_storage import FileStorageService
    from app.services.small_photos import fill_in_missing, small_path
    root = FileStorageService().base_path

    async with client(app) as c:
        await sign_in(c, studios)
        ev = await event_with(c, ["Haldi"], name="Small copies wedding")
        r = await c.post("/api/photos/upload-batch", data={"event_id": str(ev)},
                         files=[("files", ("a.webp", big(), "image/webp"))])
        assert r.status_code == 201, r.text
        photo = (await c.get(f"/api/events/{ev}/photos")).json()["data"]
        photo = (photo["photos"] if isinstance(photo, dict) else photo)[0]
        rel = photo["file_path"].split("/storage/")[-1].lstrip("/")
        small = small_path(root, rel)
        assert small.is_file(), "made on upload"

        full = await c.get(f"/storage/{rel}")
        thumb = await c.get(f"/storage/_sized/720/{rel}.webp")
        assert full.status_code == thumb.status_code == 200
        assert Image.open(io.BytesIO(thumb.content)).width == 720
        assert Image.open(io.BytesIO(full.content)).width > 720
        assert len(thumb.content) < len(full.content)
        assert "immutable" in thumb.headers["cache-control"]

        small.unlink()  # an older photo: made on request, or in the background
        assert (await c.get(f"/storage/_sized/720/{rel}.webp")).status_code == 200 and small.is_file()
        small.unlink()
        await fill_in_missing(root)
        assert small.is_file()

        r = await c.post("/api/photos/bulk-delete", json={"photo_ids": [photo["photo_id"]]})
        assert r.status_code == 200, r.text
        assert not small.exists() and not (root / rel).exists()
        assert (await c.get(f"/storage/_sized/720/{rel}.webp")).status_code == 404


async def test_small_copies_stay_inside_the_photo_folder(app):  # noqa: F811
    from app.services.file_storage import FileStorageService
    root = Path(FileStorageService().base_path)
    (root / "selfies").mkdir(exist_ok=True)
    (root / "selfies" / "x.webp").write_bytes(big(900, 600))
    async with client(app) as c:
        for path in ("..%2F..%2Fstart.py", "%2e%2e/%2e%2e/requirements.txt", "missing/none.webp"):
            assert (await c.get(f"/storage/_sized/720/{path}.webp")).status_code == 404, path
        await c.get("/storage/_sized/720/selfies/x.webp.webp")
    assert not (root / "_sized/720/selfies").exists()
