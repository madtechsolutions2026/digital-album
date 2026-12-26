"""
Event management API routes.

This module provides endpoints for creating and managing wedding events.
"""

import logging
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, status, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import noload
from pydantic import BaseModel, Field

from app.database import get_db
from app.api.deps import StudioContext, require_studio, owned_event
from app.models.event import Event
from app.models.face_embedding import FaceEmbedding
from app.exceptions import EventNotFoundError
from app.services.photo_quota import chapter_counts, clean_chapter_limits, event_quota, rename_limits, top_chapter

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/events", tags=["events"])


# Request/Response Models
class EventCreate(BaseModel):
    """Request model for creating a new event."""
    name: str = Field(..., min_length=1, max_length=200, description="Event name")
    # Required - the events table has a NOT NULL constraint on event_date.
    event_date: date = Field(..., description="Event date")
    venue: Optional[str] = Field(None, max_length=255, description="Venue / city")
    categories: Optional[List[str]] = Field(None, description="Ordered chapter names, e.g. Haldi, Mehendi")


class EventUpdate(BaseModel):
    """Partial update - only fields that are sent are changed."""
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    event_date: Optional[date] = None
    venue: Optional[str] = Field(None, max_length=255)
    cover_url: Optional[str] = Field(None, max_length=1024)
    categories: Optional[List[str]] = None
    # {main chapter: photos}; null or a missing chapter means no limit of its own
    chapter_limits: Optional[Dict[str, Optional[int]]] = None


class CategoryRename(BaseModel):
    """Rename a chapter, or remove it (to_name empty) leaving its photos uncategorized."""
    from_name: str = Field(..., min_length=1, max_length=100)
    to_name: Optional[str] = Field(None, max_length=100)


SUB_SEP = " / "  # "Chapter / Sub-chapter"


def clean_categories(names: Optional[List[str]]) -> List[str]:
    """Trim, drop blanks and case-insensitive duplicates, keep order."""
    seen, out = set(), []
    for n in names or []:
        n = (n or '').strip()[:100]
        if n and n.lower() not in seen:
            seen.add(n.lower())
            out.append(n)
    return out


def serialize_event(event: Event, photo_count: int = 0) -> dict:
    return {
        "event_id": event.event_id,
        "name": event.name,
        "event_date": event.event_date.isoformat() if event.event_date else None,
        "created_at": event.created_at.isoformat(),
        "access_code": event.access_code,
        "share_slug": event.share_slug,
        "venue": event.venue,
        "cover_url": event.cover_url,
        "categories": event.categories or [],
        "photo_count": photo_count,
        "photo_limit": event.photo_limit,
        "chapter_limits": event.chapter_limits or {},
    }


class EventResponse(BaseModel):
    """Response model for event data."""
    event_id: int
    name: str
    event_date: Optional[date]
    created_at: str
    photo_count: int = 0


class EventListResponse(BaseModel):
    """Response model for list of events."""
    success: bool
    message: str
    data: dict


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new event",
    description="Create a new wedding event for photo organization"
)
async def create_event(
    event_data: EventCreate,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    """
    Create a new private event with a generated access code + password.

    The plaintext password is only ever returned in this response - it's
    stored as a bcrypt hash from here on, so the photographer must save
    or share it now.

    Args:
        event_data: Event creation data
        db: Database session

    Returns:
        Created event details, including the one-time plaintext credentials
    """
    from app.services.auth import (
        generate_access_code, generate_password, hash_password, generate_share_slug
    )

    logger.info(f"Creating new event: {event_data.name}")

    # Generate a unique access code (astronomically unlikely to collide,
    # but retry on the rare chance it does)
    access_code = generate_access_code()
    while (await db.execute(
        select(Event).where(Event.access_code == access_code)
    )).scalar_one_or_none():
        access_code = generate_access_code()

    password = generate_password()

    event = Event(
        studio_id=ctx.studio_id,
        name=event_data.name,
        event_date=event_data.event_date,
        access_code=access_code,
        password_hash=hash_password(password),
        share_slug=generate_share_slug(),
        venue=(event_data.venue or '').strip() or None,
        categories=clean_categories(event_data.categories),
    )

    db.add(event)
    await db.commit()
    await db.refresh(event)

    from app.services.cache import events_list_cache
    events_list_cache.invalidate(f"studio:{ctx.studio_id}")

    logger.info(f"Event created: ID={event.event_id}, name={event.name}, access_code={access_code}")

    return {
        "success": True,
        "message": "Event created successfully",
        "data": {
            "event_id": event.event_id,
            "name": event.name,
            "event_date": event.event_date.isoformat() if event.event_date else None,
            "created_at": event.created_at.isoformat(),
            "access_code": access_code,
            "password": password,
            "share_slug": event.share_slug,
            "venue": event.venue,
            "categories": event.categories or [],
            "photo_limit": event.photo_limit,
        }
    }


@router.get(
    "",
    status_code=status.HTTP_200_OK,
    summary="List all events",
    description="Get all events with photo counts"
)
async def list_events(
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    """
    List all events with photo counts.

    Args:
        db: Database session

    Returns:
        List of events with metadata
    """
    from app.models.photo import Photo
    from app.services.cache import events_list_cache

    cached = events_list_cache.get(f"studio:{ctx.studio_id}")
    if cached is not None:
        return cached

    # Get all events with photo counts
    result = await db.execute(
        select(Event, func.count(Photo.photo_id).label('photo_count')).options(noload(Event.photos))
        .outerjoin(Photo, Event.event_id == Photo.event_id)
        .where(Event.studio_id == ctx.studio_id)
        .group_by(Event.event_id)
        .order_by(Event.created_at.desc())
    )

    events = [serialize_event(row[0], row[1]) for row in result.all()]

    logger.info(f"Retrieved {len(events)} events")

    response = {
        "success": True,
        "message": f"Retrieved {len(events)} events",
        "data": {
            "events": events,
            "total": len(events)
        }
    }
    events_list_cache.set(f"studio:{ctx.studio_id}", response)
    return response


@router.get(
    "/{event_id}",
    status_code=status.HTTP_200_OK,
    summary="Get event details",
    description="Get details of a specific event"
)
async def get_event(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    """
    Get event details.
    
    Args:
        event_id: Event ID
        db: Database session
        
    Returns:
        Event details with photo count
    """
    from app.models.photo import Photo
    
    # Get event with photo count
    result = await db.execute(
        select(Event, func.count(Photo.photo_id).label('photo_count')).options(noload(Event.photos))
        .outerjoin(Photo, Event.event_id == Photo.event_id)
        .where(Event.event_id == event_id, Event.studio_id == ctx.studio_id)
        .group_by(Event.event_id)
    )

    row = result.first()

    if not row:
        raise EventNotFoundError(event_id)

    data = serialize_event(row[0], row[1])
    data["updated_at"] = row[0].updated_at.isoformat()
    return {
        "success": True,
        "message": "Event retrieved successfully",
        "data": data
    }


@router.patch(
    "/{event_id}",
    status_code=status.HTTP_200_OK,
    summary="Update event details, cover or chapter order",
)
async def update_event(
    event_id: int,
    update: EventUpdate,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    from app.models.photo import Photo
    from app.services.cache import events_list_cache, event_photos_cache

    event = (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id == event_id, Event.studio_id == ctx.studio_id))).scalar_one_or_none()
    if not event:
        raise EventNotFoundError(event_id)

    fields = update.model_dump(exclude_unset=True)
    if fields.get("name"):
        event.name = fields["name"].strip()
    if fields.get("event_date"):
        event.event_date = fields["event_date"]
    if "venue" in fields:
        event.venue = (fields["venue"] or '').strip() or None
    if "cover_url" in fields:
        event.cover_url = fields["cover_url"] or None
    if "categories" in fields:
        event.categories = clean_categories(fields["categories"])
        # A chapter that is gone takes its photo limit with it
        kept = {top_chapter(c) for c in event.categories}
        event.chapter_limits = {k: v for k, v in (event.chapter_limits or {}).items() if k in kept} or None
    if "chapter_limits" in fields:
        try:
            event.chapter_limits = clean_chapter_limits(
                event, fields["chapter_limits"] or {}, await chapter_counts(db, event_id)) or None
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

    await db.commit()
    await db.refresh(event)

    events_list_cache.invalidate(f"studio:{ctx.studio_id}")
    event_photos_cache.invalidate(str(event_id))

    count = (await db.execute(
        select(func.count(Photo.photo_id)).where(Photo.event_id == event_id)
    )).scalar_one()

    return {"success": True, "message": "Event updated", "data": serialize_event(event, count)}


@router.get(
    "/{event_id}/quota",
    status_code=status.HTTP_200_OK,
    summary="Photo counter: used and left, for the event and each chapter",
)
async def get_event_quota(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    event = await owned_event(db, event_id, ctx)
    return {"success": True, "data": await event_quota(db, event)}


@router.get(
    "/{event_id}/photos",
    status_code=status.HTTP_200_OK,
    summary="List an event's photos for the studio console",
)
async def list_event_photos_admin(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    from app.models.photo import Photo

    event = (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id == event_id, Event.studio_id == ctx.studio_id))).scalar_one_or_none()
    if not event:
        raise EventNotFoundError(event_id)

    photos = (await db.execute(
        select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).where(Photo.event_id == event_id).order_by(Photo.uploaded_at.asc())
    )).scalars().all()

    return {
        "success": True,
        "message": f"Retrieved {len(photos)} photos",
        "data": {
            "event_id": event_id,
            "photos": [
                {
                    "photo_id": p.photo_id,
                    "file_path": p.file_path,
                    "category": (p.photo_metadata or {}).get("category"),
                    "photo_metadata": p.photo_metadata,
                    "uploaded_at": p.uploaded_at.isoformat(),
                }
                for p in photos
            ],
        },
    }


@router.post(
    "/{event_id}/categories/rename",
    status_code=status.HTTP_200_OK,
    summary="Rename or remove a chapter",
    description="Renames the chapter on every photo in it. With to_name empty, the chapter is "
                "removed and its photos become uncategorized (photos are never deleted here).",
)
async def rename_category(
    event_id: int,
    body: CategoryRename,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    from app.models.photo import Photo
    from app.services.cache import events_list_cache, event_photos_cache

    event = (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id == event_id, Event.studio_id == ctx.studio_id))).scalar_one_or_none()
    if not event:
        raise EventNotFoundError(event_id)

    src = body.from_name.strip()
    dst = (body.to_name or '').strip() or None

    # A chapter's sub-chapters ("Muhurtham / Rituals") follow it: renaming
    # the chapter renames them, removing it removes them too.
    sub_prefix = src + SUB_SEP

    def remap(name):
        if name == src:
            return dst, True
        if name.startswith(sub_prefix):
            return (dst + SUB_SEP + name[len(sub_prefix):]) if dst else None, True
        return name, False

    photos = (await db.execute(select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).where(Photo.event_id == event_id))).scalars().all()
    moved = 0
    for p in photos:
        meta = dict(p.photo_metadata or {})
        new, hit = remap(meta.get("category") or '')
        if hit:
            meta["category"] = new
            p.photo_metadata = meta  # reassign so SQLAlchemy sees the JSON change
            moved += 1

    dst_exists = dst != src and dst in {top_chapter(c) for c in event.categories or []}
    event.chapter_limits = rename_limits(event.chapter_limits, src, dst, dst_exists)

    cats = []
    for c in list(event.categories or []):
        new, _ = remap(c)
        if new:
            cats.append(new)
    if dst and dst not in cats:
        cats.append(dst)
    event.categories = clean_categories(cats)

    await db.commit()
    events_list_cache.invalidate(f"studio:{ctx.studio_id}")
    event_photos_cache.invalidate(str(event_id))

    return {
        "success": True,
        "message": f"Updated {moved} photo(s)",
        "data": {"categories": event.categories, "photos_updated": moved},
    }


@router.delete(
    "/{event_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete an event",
    description="Delete an event and all its photos"
)
async def delete_event(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    """
    Delete an event and all associated photos, including their stored
    image files (R2 or local storage). Face embeddings are removed via
    DB cascade along with the photos.

    Args:
        event_id: Event ID to delete
        db: Database session

    Returns:
        Success message
    """
    from urllib.parse import urlparse
    from app.models.photo import Photo
    from app.config import get_settings

    # Check if event exists
    result = await db.execute(
        select(Event).where(Event.event_id == event_id, Event.studio_id == ctx.studio_id)
    )
    event = result.scalar_one_or_none()

    if not event:
        raise EventNotFoundError(event_id)

    # Collect photo file paths before deleting DB rows
    photos_result = await db.execute(
        select(Photo.file_path).where(Photo.event_id == event_id)
    )
    file_paths = [row[0] for row in photos_result.all()]

    # Delete the underlying image files (R2 or local storage)
    settings = get_settings()
    deleted_files = 0
    if file_paths:
        if settings.STORAGE_TYPE == 'r2':
            from app.services.r2_storage import get_r2_storage_service
            r2_storage = get_r2_storage_service()
            for file_path in file_paths:
                try:
                    key = urlparse(file_path).path.lstrip('/')
                    if r2_storage.delete_file(key):
                        deleted_files += 1
                except Exception as e:
                    logger.warning(f"Failed to delete R2 object for {file_path}: {str(e)}")
        else:
            from app.services.file_storage import FileStorageService
            file_storage = FileStorageService()
            for file_path in file_paths:
                try:
                    if file_storage.delete_file(file_path):
                        deleted_files += 1
                except Exception as e:
                    logger.warning(f"Failed to delete local file {file_path}: {str(e)}")

    # Delete event (cascade will delete photos and embeddings)
    await db.delete(event)
    await db.commit()

    from app.services.cache import events_list_cache, event_photos_cache
    events_list_cache.invalidate(f"studio:{ctx.studio_id}")
    event_photos_cache.invalidate(str(event_id))

    logger.info(
        f"Event deleted: ID={event_id}, name={event.name}, "
        f"{deleted_files}/{len(file_paths)} stored files removed"
    )

    return {
        "success": True,
        "message": f"Event '{event.name}' and {deleted_files} photo(s) deleted successfully",
        "data": {
            "event_id": event_id,
            "photos_deleted": len(file_paths),
            "files_deleted": deleted_files
        }
    }


@router.post(
    "/{event_id}/process-faces",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Process faces for all photos in event (background)",
    description="Queue a background job to run face detection on all photos in an event that don't have embeddings yet"
)
async def process_event_faces(
    event_id: int,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    """
    Process faces for all photos in an event (background job).

    This endpoint queues an in-process FastAPI background task to run face
    detection on all photos that were uploaded with skip_face_detection=true
    and don't have embeddings yet.

    The job runs asynchronously in the background. Use the returned job_id to
    check status at GET /api/jobs/{job_id}/status

    Args:
        event_id: Event ID to process
        background_tasks: FastAPI background task runner
        db: Database session

    Returns:
        Job ID for status tracking
    """
    from uuid import uuid4
    from app.services.job_store import job_store
    from app.tasks.face_processing import process_faces_background

    logger.info(f"Queuing background face processing for event {event_id}")

    # Only this studio's own events
    await owned_event(db, event_id, ctx)

    # A scan already running for this event will pick up new photos only if
    # started after them, but two scans at once would index photos twice -
    # so report the running one instead of starting another.
    from app.tasks.face_processing import active_scan
    running = active_scan(event_id)
    if running and (job_store.get(running) or {}).get("status") in ("pending", "started", "processing"):
        return {
            "success": True,
            "message": "A face scan is already running for this event",
            "data": {"job_id": running, "event_id": event_id, "already_running": True},
        }

    # Queue the background task
    job_id = str(uuid4())
    job_store.create(job_id)
    background_tasks.add_task(process_faces_background, job_id, event_id)

    logger.info(f"Face processing task queued: job_id={job_id}, event_id={event_id}")

    return {
        "success": True,
        "message": "Face processing job queued successfully",
        "data": {
            "job_id": job_id,
            "event_id": event_id,
            "status": "queued",
            "status_url": f"/api/jobs/{job_id}/status"
        }
    }


@router.get(
    "/{event_id}/face-status",
    status_code=status.HTTP_200_OK,
    summary="How far Find me face indexing has got for an event",
)
async def get_face_status(event_id: int, db: AsyncSession = Depends(get_db), ctx: StudioContext = Depends(require_studio)):
    """Counts for the console: photos, photos with faces, faces saved, photos
    still waiting for a scan, and the running scan's progress if there is one."""
    from app.config import get_settings
    from app.models.photo import Photo
    from app.services.job_store import job_store
    from app.tasks.face_processing import active_scan

    model = get_settings().INSIGHTFACE_MODEL
    exists = await db.execute(select(Event.event_id).where(Event.event_id == event_id, Event.studio_id == ctx.studio_id))
    if exists.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Event not found")

    face_counts = dict(
        (
            await db.execute(
                select(FaceEmbedding.photo_id, func.count(FaceEmbedding.embedding_id))
                .join(Photo, Photo.photo_id == FaceEmbedding.photo_id)
                .where(Photo.event_id == event_id, FaceEmbedding.model_name == model)
                .group_by(FaceEmbedding.photo_id)
            )
        ).all()
    )
    rows = (
        await db.execute(select(Photo.photo_id, Photo.photo_metadata).where(Photo.event_id == event_id))
    ).all()
    waiting = sum(
        1 for pid, meta in rows
        if pid not in face_counts and (meta or {}).get("faces_scanned") != model
    )

    scan = None
    job_id = active_scan(event_id)
    job = job_store.get(job_id) if job_id else None
    if job and job.get("status") in ("pending", "started", "processing"):
        scan = {"job_id": job_id, "status": job.get("status"), "progress": job.get("progress")}

    return {
        "success": True,
        "data": {
            "event_id": event_id,
            "total_photos": len(rows),
            "photos_with_faces": len(face_counts),
            "faces_saved": sum(face_counts.values()),
            "photos_waiting": waiting,
            "scan": scan,
        },
    }


@router.get(
    "/{event_id}/folders",
    status_code=status.HTTP_200_OK,
    summary="Get ceremony folders breakdown for an event",
)
async def get_event_folders(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
):
    from app.models.photo import Photo
    from app.models.guest import Guest

    ev_res = await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id == event_id, Event.studio_id == ctx.studio_id))
    event = ev_res.scalar_one_or_none()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    photos_res = await db.execute(
        select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).where(Photo.event_id == event_id).order_by(Photo.uploaded_at.desc())
    )
    photos = photos_res.scalars().all()

    DEFAULT_FOLDERS = [
        "Haldi",
        "Mehendi",
        "Sangeet",
        "Shaadi",
        "Reception",
        "Pre-Wedding",
        "Cocktail",
        "Other",
    ]

    STANDARD_FOLDERS = event.categories or DEFAULT_FOLDERS
    folders_map = {f: {"name": f, "count": 0, "cover_url": None, "photos": []} for f in STANDARD_FOLDERS}

    for p in photos:
        cat = "Other"
        if p.photo_metadata and isinstance(p.photo_metadata, dict):
            cat = p.photo_metadata.get("category") or "Other"
        if cat not in folders_map:
            folders_map[cat] = {"name": cat, "count": 0, "cover_url": None, "photos": []}

        folders_map[cat]["count"] += 1
        item = {
            "photo_id": p.photo_id,
            "file_path": p.file_path,
            "category": cat,
            "uploaded_at": p.uploaded_at.isoformat() if p.uploaded_at else None,
        }
        if not folders_map[cat]["cover_url"]:
            folders_map[cat]["cover_url"] = p.file_path
        if len(folders_map[cat]["photos"]) < 24:
            folders_map[cat]["photos"].append(item)

    guests_count_res = await db.execute(
        select(func.count(Guest.guest_id)).where(Guest.event_id == event_id)
    )
    total_guests = guests_count_res.scalar_one() or 0

    return {
        "success": True,
        "data": {
            "event_id": event_id,
            "event_name": event.name,
            "access_code": event.access_code,
            "total_photos": len(photos),
            "total_guests": total_guests,
            "folders": list(folders_map.values()),
        }
    }

