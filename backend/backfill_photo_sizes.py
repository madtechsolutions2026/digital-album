"""
One-time fix: record width/height for photos uploaded before sizes were
stored, so the client album can lay out full-frame rows without waiting
for every image to load.

    py backfill_photo_sizes.py            # all events
    py backfill_photo_sizes.py --event 9  # one event
"""
import argparse
import asyncio
import io
import urllib.request

from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import noload

from app.database import async_session_maker
from app.models.photo import Photo
from app.services.file_storage import FileStorageService


def read_size(file_path: str):
    try:
        if file_path.startswith(("http://", "https://")):
            # The first 256 KB is enough for the header; fall back to the whole file
            for rng in ("bytes=0-262143", None):
                headers = {"User-Agent": "digital-album/1.0"}
                if rng:
                    headers["Range"] = rng
                with urllib.request.urlopen(urllib.request.Request(file_path, headers=headers), timeout=60) as r:
                    data = r.read()
                try:
                    return Image.open(io.BytesIO(data)).size
                except Exception:
                    continue
            return None
        path = FileStorageService().get_full_path(file_path.split("/storage/", 1)[-1])
        with Image.open(path) as im:
            return im.size
    except Exception as e:
        print(f"  skipped {file_path}: {e}")
        return None


async def main(event_id):
    async with async_session_maker() as db:
        q = select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event))
        if event_id:
            q = q.where(Photo.event_id == event_id)
        photos = [p for p in (await db.execute(q)).scalars() if not (p.photo_metadata or {}).get("stored_size")]
        print(f"{len(photos)} photos need a size")
        done = 0
        for p in photos:
            size = await asyncio.to_thread(read_size, p.file_path)
            if not size:
                continue
            meta = dict(p.photo_metadata or {})
            meta["stored_size"] = {"width": size[0], "height": size[1]}
            p.photo_metadata = meta
            done += 1
        await db.commit()
    print(f"Recorded sizes for {done} photos. Refresh the album in about 15 seconds to see them.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--event", type=int, default=None)
    asyncio.run(main(ap.parse_args().event))
