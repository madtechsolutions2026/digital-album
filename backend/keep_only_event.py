"""
Delete every event except one, e.g. to leave only a single client album.

Only database records are removed (events and their photos, face data,
guests and matches, which the database deletes along with each event).
Photo FILES are never touched - nothing is deleted from R2 or disk.

Safe by default: without --yes it only shows what would be deleted.
It refuses to delete anything if the event to keep does not exist yet.

Usage (from the backend folder):
    py keep_only_event.py --keep "Ramya & Lathendra"          # preview
    py keep_only_event.py --keep "Ramya & Lathendra" --yes    # delete the others

Uses DATABASE_URL from backend/.env, or from the environment if set
(e.g. Railway's public database URL to clean production).
"""
import argparse
import asyncio
import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).parent))

from sqlalchemy import text

from app.config import get_settings
from app.database import async_session_maker


async def main(keep: str, yes: bool) -> None:
    host = urlparse(get_settings().DATABASE_URL).hostname or "?"
    print(f"Database: {host}")

    async with async_session_maker() as db:
        rows = (await db.execute(text(
            "SELECT e.event_id, e.name, COUNT(p.photo_id) "
            "FROM events e LEFT JOIN photos p ON p.event_id = e.event_id "
            "GROUP BY e.event_id, e.name ORDER BY e.event_id"
        ))).all()

        kept = [r for r in rows if r[1].strip().lower() == keep.strip().lower()]
        if not kept:
            names = ", ".join(r[1] for r in rows) or "none"
            sys.exit(f'No event named "{keep}" here (events: {names}). Import it first - nothing was deleted.')

        doomed = [r for r in rows if r not in kept]
        print(f'Keeping : {kept[0][1]} (id {kept[0][0]}, {kept[0][2]} photos)')
        if not doomed:
            print("Nothing else to delete.")
            return
        print("Deleting:")
        for event_id, name, photos in doomed:
            print(f"   - {name} (id {event_id}, {photos} photos)")

        if not yes:
            print("\nPreview only. Run again with --yes to delete these events.")
            return

        await db.execute(text("DELETE FROM events WHERE event_id = ANY(:ids)"), {"ids": [r[0] for r in doomed]})
        await db.commit()
        print(f"\nDeleted {len(doomed)} events. Photo files in R2 and on disk were left untouched.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--keep", required=True, help="Exact name of the event to keep")
    ap.add_argument("--yes", action="store_true", help="Actually delete (otherwise preview only)")
    args = ap.parse_args()
    asyncio.run(main(args.keep, args.yes))
