"""
Per-studio usage and the storage allowance.

A plan's storage is counted by the size of the photos the studio uploads (the
camera files), not the small copies kept on the server. The browser and the
Google Drive import tell us each original's size; photos from before that
count at their stored size. Deleting photos frees their space at once.
"""

import logging
import os
import shutil
from typing import Dict, Optional

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

MB = 1024 * 1024
GB = 1024 * MB

# What one photo takes from the plan, in SQL
_PLAN_BYTES = ("GREATEST(COALESCE((p.photo_metadata->>'original_size_bytes')::bigint, 0),"
               " COALESCE((p.photo_metadata->>'file_size_bytes')::bigint, 0))")

# Uploads arrive as many requests at once and each sees only committed photos.
# This close to the limit they take turns, so together they can't pass it. It
# covers what a browser has in flight (400 photos of 25 MB).
TURN_TAKING_BYTES = 10 * GB
_LOCK_SPACE = 5001  # first key of the advisory lock; the studio id is the second

# Uploads stop before the server's own disk is full: a full disk stops the database
DISK_RESERVE = 1 * GB


async def usage_by_studio(db: AsyncSession, studio_id: int | None = None) -> Dict[int, dict]:
    where = "WHERE e.studio_id = :sid" if studio_id is not None else ""
    rows = (await db.execute(text(f"""
        SELECT e.studio_id,
               COUNT(DISTINCT e.event_id) AS events,
               COUNT(p.photo_id) AS photos,
               COALESCE(SUM({_PLAN_BYTES}), 0) AS bytes,
               COALESCE(SUM((p.photo_metadata->>'file_size_bytes')::bigint), 0) AS disk_bytes
        FROM events e
        LEFT JOIN photos p ON p.event_id = e.event_id
        {where}
        GROUP BY e.studio_id
    """), {"sid": studio_id} if studio_id is not None else {})).all()
    return {r.studio_id: {"events": r.events, "photos": r.photos, "bytes": int(r.bytes),
                          "disk_bytes": int(r.disk_bytes)} for r in rows}


async def studio_usage(db: AsyncSession, studio_id: int) -> dict:
    return (await usage_by_studio(db, studio_id)).get(
        studio_id, {"events": 0, "photos": 0, "bytes": 0, "disk_bytes": 0})


async def event_storage(db: AsyncSession, event) -> dict:
    """Storage of the studio, this event and each of its main chapters."""
    from app.models.studio import Studio

    rows = (await db.execute(text(f"""
        SELECT e.event_id = :eid AS here,
               split_part(COALESCE(p.photo_metadata->>'category', ''), ' / ', 1) AS chapter,
               SUM({_PLAN_BYTES}) AS bytes
        FROM events e JOIN photos p ON p.event_id = e.event_id
        WHERE e.studio_id = :sid GROUP BY 1, 2
    """), {"eid": event.event_id, "sid": event.studio_id})).all()
    studio = await db.get(Studio, event.studio_id)
    limit = (studio.storage_limit_mb or 0) * MB if studio else 0
    used = sum(int(r.bytes) for r in rows)
    return {
        "used": used,
        "limit": limit,
        "left": max(0, limit - used) if limit else None,
        "event": sum(int(r.bytes) for r in rows if r.here),
        "chapters": {r.chapter: int(r.bytes) for r in rows if r.here},
    }


async def storage_left(db: AsyncSession, studio, wanted: int) -> Optional[int]:
    """Bytes this studio may still upload; None = no limit. Near the limit the
    answer is exact until this transaction ends."""
    limit = (studio.storage_limit_mb or 0) * MB
    if not limit:
        return None
    left = limit - (await studio_usage(db, studio.studio_id))["bytes"]
    if left - wanted < TURN_TAKING_BYTES:
        await db.execute(text("SELECT pg_advisory_xact_lock(:space, :id)"),
                         {"space": _LOCK_SPACE, "id": studio.studio_id})
        left = limit - (await studio_usage(db, studio.studio_id))["bytes"]
    return max(0, left)


def plan_size(mb: int) -> str:
    """100 GB, 1 TB, 512 MB."""
    for unit, size in (("TB", 1024 * 1024), ("GB", 1024)):
        if mb >= size:
            return f"{mb / size:.1f}".removesuffix(".0") + f" {unit}"
    return f"{mb} MB"


def storage_full_message(studio) -> str:
    return (f"Your {plan_size(studio.storage_limit_mb)} of storage is full. "
            "Delete photos you don't need, or contact MadTech to add more.")


def server_disk_low() -> bool:
    from app.config import get_settings
    settings = get_settings()
    if settings.STORAGE_TYPE != "local":
        return False
    try:
        path = settings.STORAGE_PATH if os.path.isdir(settings.STORAGE_PATH) else "."
        low = shutil.disk_usage(path).free < DISK_RESERVE
    except OSError:
        return False
    if low:
        logger.error("Server disk almost full: photo uploads are refused until it is enlarged")
    return low


SERVER_FULL = "Uploads are paused for a short time. Please contact MadTech."
