"""
Photo allowance of an event.

Plans are sold by storage (studio_usage.py), so events have no photo limit
unless MadTech sets one: photo_limit photos in all (0 = no limit). The studio may also
cap its chapters (event.chapter_limits, by main chapter name); sub-chapters
("Muhurtham / Rituals") count towards their main chapter. A chapter without a
cap shares whatever the event has left. Counts are always read from the photos
themselves, so deleting photos frees their places at once.
"""

from typing import Dict, Optional

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

SUB_SEP = " / "

# Uploads arrive as many requests at once, and each sees only committed photos.
# Within this many photos of a limit they take turns, so together they can
# never pass it; further away they stay fully parallel. It must exceed what can
# be in flight (the browser sends 20 requests of 20 photos).
TURN_TAKING_MARGIN = 1000
_LOCK_SPACE = 5000  # first key of the advisory lock; the event id is the second


def top_chapter(name: Optional[str]) -> str:
    return (name or "").split(SUB_SEP)[0]


async def chapter_counts(db: AsyncSession, event_id: int) -> Dict[str, int]:
    """Photos per main chapter; "" holds photos without a chapter."""
    from app.models.photo import Photo
    category = func.coalesce(Photo.photo_metadata["category"].as_string(), "")
    rows = await db.execute(select(category, func.count()).where(Photo.event_id == event_id).group_by(category))
    out: Dict[str, int] = {}
    for name, n in rows:
        out[top_chapter(name)] = out.get(top_chapter(name), 0) + n
    return out


def build_quota(event, counts: Dict[str, int]) -> dict:
    limits = event.chapter_limits or {}
    names = []
    for c in list(event.categories or []) + list(counts):
        if top_chapter(c) and top_chapter(c) not in names:
            names.append(top_chapter(c))
    used = sum(counts.values())
    limit = event.photo_limit or 0
    return {
        "used": used,
        "limit": limit,
        "left": max(0, limit - used) if limit else None,
        "planned": sum(limits.values()),
        "no_chapter": counts.get("", 0),
        "chapters": [
            {"name": n, "used": counts.get(n, 0), "limit": limits.get(n),
             "left": max(0, limits[n] - counts.get(n, 0)) if limits.get(n) else None}
            for n in names
        ],
    }


async def event_quota(db: AsyncSession, event) -> dict:
    """Photo counts and limits, plus the storage behind them (studio_usage.py)."""
    from app.services.studio_usage import event_storage
    quota = build_quota(event, await chapter_counts(db, event.event_id))
    storage = await event_storage(db, event)
    chapters = storage.pop("chapters")
    for c in quota["chapters"]:
        c["bytes"] = chapters.get(c["name"], 0)
    return {**quota, "storage": storage}


def _room(event, counts: Dict[str, int], chapter: str) -> tuple[Optional[int], Optional[int]]:
    """(places left in the event, places left in the chapter); None = no limit."""
    in_event = event.photo_limit - sum(counts.values()) if event.photo_limit else None
    cap = (event.chapter_limits or {}).get(chapter)
    in_chapter = cap - counts.get(chapter, 0) if cap else None
    return in_event, in_chapter


async def lock_event_photos(db: AsyncSession, event_id: int) -> None:
    """Held until this transaction ends."""
    await db.execute(text("SELECT pg_advisory_xact_lock(:space, :id)"), {"space": _LOCK_SPACE, "id": event_id})


async def far_from_limit(db: AsyncSession, event, category: Optional[str]) -> bool:
    """True when the next hundred photos need no check of their own (long imports)."""
    free = [n for n in _room(event, await chapter_counts(db, event.event_id), top_chapter(category)) if n is not None]
    return not free or min(free) >= 2 * TURN_TAKING_MARGIN


async def places_for(db: AsyncSession, event, category: Optional[str], wanted: int, moving: bool = False) -> int:
    """How many of `wanted` photos fit into this chapter now. With moving=True the
    photos are already in the event, so only the chapter's own limit counts."""
    chapter = top_chapter(category)

    def places(counts):
        in_event, in_chapter = _room(event, counts, chapter)
        free = [n for n in (None if moving else in_event, in_chapter) if n is not None]
        return min(free) if free else None

    free = places(await chapter_counts(db, event.event_id))
    if free is not None and (moving or free - wanted < TURN_TAKING_MARGIN):
        await lock_event_photos(db, event.event_id)
        free = places(await chapter_counts(db, event.event_id))
    return wanted if free is None else max(0, min(wanted, free))


def full_message(event, counts: Dict[str, int], category: Optional[str]) -> str:
    """Why no more photos fit, in the studio's words."""
    chapter = top_chapter(category)
    in_event, in_chapter = _room(event, counts, chapter)
    if in_event is not None and in_event <= 0:
        return (f"This event has reached its {event.photo_limit:,} photos. "
                "Delete photos you don't need, or contact MadTech to add more.")
    if in_chapter is not None:
        cap = event.chapter_limits[chapter]
        if in_chapter <= 0:
            return f"{chapter} is full ({cap:,} photos). Raise its limit in the photo counter, or upload to another chapter."
        return f"Only {in_chapter:,} more photos fit in {chapter} (limit {cap:,})."
    return f"Only {in_event:,} more photos fit in this event."


def clean_chapter_limits(event, limits: Dict[str, Optional[int]], counts: Dict[str, int]) -> Dict[str, int]:
    """Validate the studio's split. Raises ValueError with a message for the studio."""
    tops = {top_chapter(c) for c in event.categories or []}
    out: Dict[str, int] = {}
    for name, n in (limits or {}).items():
        if n is None:
            continue
        if name not in tops:
            raise ValueError(f"There is no chapter called {name}.")
        if n < 1:
            raise ValueError(f"Enter at least 1 photo for {name}, or leave it blank for no limit.")
        if n < counts.get(name, 0):
            raise ValueError(f"{name} already has {counts[name]:,} photos, so its limit can't be lower than that.")
        out[name] = n
    total = sum(out.values())
    if event.photo_limit and total > event.photo_limit:
        raise ValueError(f"Your chapters add up to {total:,} photos, but this event has {event.photo_limit:,}. "
                         f"Take {total - event.photo_limit:,} off.")
    return out


def rename_limits(limits: Optional[Dict[str, int]], src: str, dst: Optional[str], dst_exists: bool) -> Optional[Dict[str, int]]:
    """Carry a chapter's limit through a rename. Removing a chapter drops it;
    joining two chapters adds their limits, or lifts them if one had none."""
    limits = dict(limits or {})
    if SUB_SEP in src:
        return limits or None
    moved = limits.pop(src, None)
    if dst and SUB_SEP not in dst:
        if not dst_exists:
            if moved:
                limits[dst] = moved
        elif moved and limits.get(dst):
            limits[dst] += moved
        else:
            limits.pop(dst, None)
    return limits or None
