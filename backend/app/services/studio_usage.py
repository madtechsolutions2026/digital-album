"""Per-studio usage: events, photos and bytes of photo storage."""

from typing import Dict

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

_USAGE_SQL = text("""
    SELECT e.studio_id,
           COUNT(DISTINCT e.event_id) AS events,
           COUNT(p.photo_id) AS photos,
           COALESCE(SUM((p.photo_metadata->>'file_size_bytes')::bigint), 0) AS bytes
    FROM events e
    LEFT JOIN photos p ON p.event_id = e.event_id
    {where}
    GROUP BY e.studio_id
""")


async def usage_by_studio(db: AsyncSession, studio_id: int | None = None) -> Dict[int, dict]:
    where = "WHERE e.studio_id = :sid" if studio_id is not None else ""
    sql = text(_USAGE_SQL.text.replace("{where}", where))
    rows = (await db.execute(sql, {"sid": studio_id} if studio_id is not None else {})).all()
    return {r.studio_id: {"events": r.events, "photos": r.photos, "bytes": int(r.bytes)} for r in rows}


async def studio_usage(db: AsyncSession, studio_id: int) -> dict:
    return (await usage_by_studio(db, studio_id)).get(studio_id, {"events": 0, "photos": 0, "bytes": 0})
