"""
Google Drive folder import for a studio's event.

POST /api/events/{event_id}/drive-import  {link, chapter}
    Reads the shared folder, answers at once with what it found, and copies
    the photos in a background job. Poll GET /api/jobs/{job_id}/status.
    Choosing the same folder again resumes it: photos already in a chapter
    (same file name) are skipped, as with a browser upload.
"""

import asyncio
import logging
import os
import time
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import noload

from app.api.deps import StudioContext, owned_event, require_studio
from app.database import get_db, async_session_maker
from app.services.drive_import import (
    MAX_DOWNLOAD_BYTES, DriveClient, DriveImportError, build_plan, parse_folder_id, ready_to_store, to_webp, webp_name,
)
from app.services.job_store import job_store
from app.services.photo_quota import chapter_counts, event_quota, far_from_limit, full_message, places_for

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/events", tags=["drive-import"])

# One import per event at a time; a second request reports the running one
_active_imports: dict = {}
DOWNLOAD_WORKERS = 64  # photos fetched from Drive at the same time (small 1920px WebP previews)
FULL_DOWNLOADS = 6     # camera originals in memory at once, when no preview is available


class DriveImportRequest(BaseModel):
    link: str = Field(..., min_length=10, max_length=2000)
    chapter: Optional[str] = Field(None, max_length=100)


def _api_key() -> str:
    from app.config import get_settings
    return (get_settings().GOOGLE_API_KEY or "").strip()


@router.post("/{event_id}/drive-import", status_code=202)
async def start_drive_import(
    event_id: int,
    body: DriveImportRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio),
):
    event = await owned_event(db, event_id, ctx)

    running = _active_imports.get(event_id)
    if running and (job_store.get(running) or {}).get("status") in ("pending", "started", "processing"):
        return {"success": True, "message": "A Drive import is already running for this event",
                "data": {"job_id": running, "already_running": True}}

    folder_id = parse_folder_id(body.link)
    if not folder_id:
        raise HTTPException(status_code=400, detail="That doesn't look like a Google Drive folder link.")

    chapters = list(event.categories or [])
    root_chapter = (body.chapter or "").strip() or (chapters[0] if chapters else "Other")

    client = DriveClient(_api_key()) if _api_key() else None
    if client is None:
        raise HTTPException(status_code=503, detail="Google Drive import isn't switched on yet. Please contact MadTech.")
    try:
        plan = await build_plan(client, folder_id, root_chapter)
    except DriveImportError as e:
        await client.close()
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        await client.close()
        raise

    if plan.total == 0:
        await client.close()
        raise HTTPException(status_code=400, detail=(
            "No JPEG, PNG or WebP photos were found in that folder"
            + (f" ({plan.skipped_other} other files, such as videos or RAW, were left out)." if plan.skipped_other else ".")
        ))

    job_id = str(uuid4())
    job_store.create(job_id)
    job_store.update(job_id, progress={"done": 0, "total": plan.total, "added": 0, "skipped": 0, "failed": 0,
                                       "current": "Starting..."})
    _active_imports[event_id] = job_id
    background_tasks.add_task(_run_import, job_id, event_id, ctx.studio_id, client, plan)

    return {
        "success": True,
        "message": f"Importing {plan.total} photos from \"{plan.folder_name}\"",
        "data": {
            "job_id": job_id,
            "folder_name": plan.folder_name,
            "total": plan.total,
            "chapters": [{"name": k, "count": len(v)} for k, v in plan.chapters.items()],
            "skipped_other": plan.skipped_other,
            "quota": await event_quota(db, event),
        },
    }


def _photo_service(db: AsyncSession):
    from app.config import get_settings
    from app.repositories import PhotoRepository
    from app.services import FileStorageService, ImageValidator, PhotoService, get_face_service

    r2 = None
    if get_settings().STORAGE_TYPE == "r2":
        from app.services.r2_storage import get_r2_storage_service
        try:
            r2 = get_r2_storage_service()
        except ValueError:
            r2 = None
    return PhotoService(photo_repository=PhotoRepository(db), image_validator=ImageValidator(),
                        file_storage=FileStorageService(), face_service_factory=get_face_service, r2_storage=r2)


async def _run_import(job_id: str, event_id: int, studio_id: int, client: DriveClient, plan) -> None:
    from app.models.event import Event
    from app.models.photo import Photo
    from app.models.studio import Studio
    from app.services.cache import event_photos_cache, events_list_cache
    from app.services.studio_usage import server_disk_low, storage_full_message, studio_usage

    prog = {"done": 0, "total": plan.total, "added": 0, "skipped": 0, "failed": 0, "over_limit": 0, "current": "",
            "fast": 0, "full": 0, "started": time.time()}
    job_store.update(job_id, status="processing", progress=dict(prog))
    try:
        async with async_session_maker() as db:
            event = (await db.execute(select(Event).options(noload(Event.photos))
                                      .where(Event.event_id == event_id))).scalar_one()

            # New chapters from sub-folder names, matched to existing ones regardless of case
            existing = list(event.categories or [])
            by_lower = {c.lower(): c for c in existing}
            rename = {}
            for name in plan.chapters:
                if name.lower() in by_lower:
                    rename[name] = by_lower[name.lower()]
                else:
                    existing.append(name)
                    by_lower[name.lower()] = name
                    rename[name] = name
            if existing != list(event.categories or []):
                event.categories = existing
                await db.commit()

            # Photos already in each chapter, by file name, so a re-run resumes
            have = {}
            rows = await db.execute(select(Photo.photo_metadata).where(Photo.event_id == event_id))
            for (meta,) in rows:
                meta = meta or {}
                if meta.get("original_filename"):
                    have.setdefault(meta.get("category") or "", set()).add(meta["original_filename"])

            studio = await db.get(Studio, studio_id)
            limit = (studio.storage_limit_mb or 0) * 1024 * 1024
            used = (await studio_usage(db, studio_id))["bytes"] if limit else 0

            service = _photo_service(db)

            # Everything still to copy, in chapter order
            queue = []
            for drive_chapter, files in plan.chapters.items():
                chapter = rename[drive_chapter]
                done_names = have.setdefault(chapter, set())
                for f in files:
                    if webp_name(f.name) in done_names or f.name in done_names:
                        prog["skipped"] += 1
                        prog["done"] += 1
                    elif f.size and f.size > MAX_DOWNLOAD_BYTES:
                        prog["failed"] += 1
                        prog["done"] += 1
                    else:
                        queue.append((chapter, f))
            job_store.update(job_id, progress=dict(prog))

            # Several downloads at once (network-bound), shrinking limited to the
            # server's cores (CPU-bound), saving one at a time on the shared session.
            cpu = asyncio.Semaphore(max(1, min(4, os.cpu_count() or 1)))
            big = asyncio.Semaphore(FULL_DOWNLOADS)
            save_lock = asyncio.Lock()
            full_chapters = {}  # chapter -> why nothing more fits
            unchecked = {"chapter": None, "n": 0}  # photos that may go in before counting again
            state = {"used": used, "full": False, "next": 0, "unsaved": 0, "last_commit": time.monotonic()}

            async def worker():
                while not state["full"] and state["next"] < len(queue):
                    if job_store.is_cancel_requested(job_id):
                        return
                    chapter, f = queue[state["next"]]
                    state["next"] += 1
                    name = webp_name(f.name)
                    if chapter in full_chapters:  # don't download what can't be kept
                        prog["over_limit"] += 1
                        prog["done"] += 1
                        job_store.update(job_id, progress=dict(prog))
                        continue
                    if limit and state["used"] + (f.size or 0) > limit or server_disk_low():
                        state["full"] = True
                        return
                    prog["current"] = f"{chapter}: {f.name}"
                    try:
                        raw = await client.preview_1920(f)
                        if raw is not None:
                            prog["fast"] += 1
                        if raw is not None and ready_to_store(raw):
                            data = raw
                        elif raw is not None:
                            async with cpu:
                                data = await asyncio.to_thread(to_webp, raw)
                        else:
                            prog["full"] += 1
                            async with big:
                                raw = await client.download(f.file_id)
                                async with cpu:
                                    data = await asyncio.to_thread(to_webp, raw)
                        del raw
                        async with save_lock:
                            size = max(f.size or 0, len(data))  # what it takes from the plan
                            if limit and state["used"] + size > limit:
                                state["full"] = True
                                return
                            if unchecked["chapter"] == chapter and unchecked["n"] > 0:
                                unchecked["n"] -= 1
                            elif await far_from_limit(db, event, chapter):
                                unchecked.update(chapter=chapter, n=100)
                            elif not await places_for(db, event, chapter, 1):
                                full_chapters[chapter] = full_message(event, await chapter_counts(db, event_id), chapter)
                                await db.commit()  # lets waiting uploads go on
                                state["unsaved"] = 0
                                prog["over_limit"] += 1
                                prog["done"] += 1
                                job_store.update(job_id, progress=dict(prog))
                                continue
                            # A savepoint per photo; the real commit every 25 photos or 3 seconds
                            async with db.begin_nested():
                                await service.upload_photo(file_content=data, filename=name, event_id=event_id,
                                                           skip_face_detection=True, category=chapter, original_bytes=size)
                            state["unsaved"] += 1
                            if state["unsaved"] >= 25 or time.monotonic() - state["last_commit"] > 3:
                                await db.commit()
                                state["unsaved"] = 0
                                state["last_commit"] = time.monotonic()
                                if limit:  # include what was uploaded or deleted meanwhile
                                    state["used"] = (await studio_usage(db, studio_id))["bytes"]
                            else:
                                state["used"] += size
                            have[chapter].add(name)
                        prog["added"] += 1
                    except Exception as e:  # one bad file never stops the import
                        prog["failed"] += 1
                        logger.warning(f"Drive import: {f.name} failed: {e}")
                    prog["done"] += 1
                    job_store.update(job_id, progress=dict(prog))
                    if prog["done"] % 25 == 0:
                        event_photos_cache.invalidate(str(event_id))

            await asyncio.gather(*(worker() for _ in range(min(DOWNLOAD_WORKERS, len(queue) or 1))))
            await db.commit()

            if job_store.is_cancel_requested(job_id):
                job_store.update(job_id, status="cancelled", progress=dict(prog))
                return
            if state["full"]:
                job_store.update(job_id, status="failed", progress=dict(prog),
                                 error=storage_full_message(studio) if limit else "The import stopped. Please contact MadTech.")
                return

        events_list_cache.invalidate(f"studio:{studio_id}")
        event_photos_cache.invalidate(str(event_id))
        prog["current"] = ""
        if full_chapters:
            prog["limit_message"] = " ".join(dict.fromkeys(full_chapters.values()))
        job_store.update(job_id, status="completed", progress=dict(prog), result=dict(prog))

        # One background scan finds faces in everything new, for Find me
        if prog["added"]:
            from app.tasks.face_processing import active_scan, process_faces_background
            running = active_scan(event_id)
            if not (running and (job_store.get(running) or {}).get("status") in ("pending", "started", "processing")):
                scan_id = str(uuid4())
                job_store.create(scan_id)
                await process_faces_background(scan_id, event_id)
    except DriveImportError as e:
        job_store.update(job_id, status="failed", progress=dict(prog), error=str(e))
    except Exception as e:
        logger.exception("Drive import failed")
        job_store.update(job_id, status="failed", progress=dict(prog), error=f"Import stopped: {e.__class__.__name__}")
    finally:
        await client.close()
        if _active_imports.get(event_id) == job_id:
            _active_imports.pop(event_id, None)
