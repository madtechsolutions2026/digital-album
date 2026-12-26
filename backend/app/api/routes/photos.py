"""
Photo API routes.

This module defines API endpoints for photo upload and face search operations.
"""

import logging
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, UploadFile, File, Form, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from sqlalchemy.orm import noload

from app.database import get_db
from app.api.deps import StudioContext, require_studio, owned_event
from app.api.schemas import (
    PhotoUploadResponse, PhotoUploadData,
    FaceSearchResponse, FaceSearchData, PhotoMatch, BoundingBox,
    HealthCheckResponse, HealthCheckData
)
from app.services import (
    ImageValidator,
    FileStorageService,
    get_face_service,
    PhotoService
)
from app.repositories import PhotoRepository
from app.exceptions import ValidationError
from app.services.auth import verify_gallery_access
from app.services.photo_quota import chapter_counts, event_quota, full_message, places_for, top_chapter
from app.services.studio_usage import SERVER_FULL, server_disk_low, storage_full_message, storage_left


logger = logging.getLogger(__name__)

# Create router
router = APIRouter(prefix="/api/photos", tags=["photos"])


# Dependency to create PhotoService with all dependencies
async def get_photo_service(db: AsyncSession = Depends(get_db)) -> PhotoService:
    """
    Create PhotoService with all dependencies.
    
    Args:
        db: Database session from dependency injection
        
    Returns:
        PhotoService instance
    """
    from app.config import get_settings
    settings = get_settings()
    
    photo_repo = PhotoRepository(db)
    image_validator = ImageValidator()
    file_storage = FileStorageService()

    # Initialize R2 storage if configured (cached singleton - avoids
    # rebuilding the boto3 client/connection pool on every request)
    r2_storage = None
    if settings.STORAGE_TYPE == 'r2':
        from app.services.r2_storage import get_r2_storage_service
        try:
            r2_storage = get_r2_storage_service()
        except ValueError as e:
            logger.warning(f"R2 storage not configured properly: {e}")

    return PhotoService(
        photo_repository=photo_repo,
        image_validator=image_validator,
        file_storage=file_storage,
        # Pass the getter itself, not its result - calling get_face_service()
        # loads the InsightFace model, which should only happen for requests
        # that actually run face detection, not every upload/search call.
        face_service_factory=get_face_service,
        r2_storage=r2_storage
    )


async def _match_new_photo(db, photo_service, event_id: int, photo_id: int, file_content: bytes) -> None:
    """Compare a new photo with the selfies of guests already registered for the event."""
    try:
        from app.models.guest import Guest
        from app.models.guest_match import GuestMatch
        from app.services.aws_rekognition import get_aws_rekognition_service
        from sqlalchemy import select
        import os

        guests_res = await db.execute(select(Guest).where(Guest.event_id == event_id))
        event_guests = guests_res.scalars().all()
        if event_guests:
            rekognition = get_aws_rekognition_service()
            for guest in event_guests:
                try:
                    selfie_full = photo_service.file_storage.get_absolute_path(guest.selfie_path)
                    if not os.path.exists(selfie_full):
                        continue
                    with open(selfie_full, "rb") as sf:
                        selfie_bytes = sf.read()

                    matches = rekognition.compare_faces(
                        source_image_bytes=selfie_bytes,
                        target_image_bytes=file_content,
                    )
                    for m in matches:
                        guest_match = GuestMatch(
                            event_id=event_id,
                            guest_id=guest.guest_id,
                            photo_id=photo_id,
                            similarity=m.similarity,
                            confidence=m.confidence,
                            status=m.tier,
                            bounding_box=m.bounding_box,
                        )
                        db.add(guest_match)
                        if m.tier == "confirmed":
                            guest.status = "matched"
                        elif m.is_review_required and guest.status != "matched":
                            guest.status = "needs_review"
                except Exception as match_err:
                    logger.warning(f"Error matching photo {photo_id} with guest {guest.guest_id}: {match_err}")
            await db.commit()
    except Exception as bg_err:
        logger.warning(f"Background face indexing note: {bg_err}")


@router.post(
    "/upload",
    response_model=PhotoUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a photo to an event",
    description="""
    Upload a photo to a wedding event with automatic face detection.
    
    The system will:
    1. Validate the image (format, size, dimensions)
    2. Detect all faces in the photo
    3. Extract facial embeddings for similarity search
    4. Store the photo and embeddings in the database
    
    Supported formats: JPEG, PNG, WEBP
    Maximum file size: 10MB
    Maximum dimensions: 8000x8000 pixels
    
    If no faces are detected, the photo is still stored but won't be searchable by face.
    """
)
async def upload_photo(
    file: Annotated[UploadFile, File(description="Image file to upload")],
    event_id: Annotated[int, Form(description="ID of the event this photo belongs to")],
    skip_face_detection: Annotated[bool, Form(description="Skip face detection for faster upload")] = False,
    category: Annotated[Optional[str], Form(description="Optional sub-category label, e.g. the folder name (Haldi, Groom Home)")] = None,
    original_size: Annotated[Optional[int], Form(ge=0, description="Size in bytes before the browser shrank it")] = None,
    photo_service: PhotoService = Depends(get_photo_service),
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio)
) -> PhotoUploadResponse:
    """
    Upload a photo to an event with face detection.
    
    Args:
        file: Uploaded image file
        event_id: ID of the event
        photo_service: Photo service (injected)
        db: Database session (injected)
        
    Returns:
        PhotoUploadResponse with photo_id, face_count, and optional warning
        
    Raises:
        ValidationError: If image validation fails (400)
        EventNotFoundError: If event doesn't exist (404)
        DatabaseError: If database operation fails (503)
    """
    logger.info(
        f"Photo upload request: filename={file.filename}, event_id={event_id}",
        extra={"uploaded_filename": file.filename, "event_id": event_id}
    )

    # Only into this studio's own events, and within its storage allowance
    event = await owned_event(db, event_id, ctx)
    if server_disk_low():
        raise HTTPException(status_code=507, detail=SERVER_FULL)
    size = max(original_size or 0, file.size or 0)
    left = await storage_left(db, ctx.studio, size)
    if left is not None and size > left:
        raise HTTPException(status_code=413, detail=storage_full_message(ctx.studio))
    
    # Validate file was provided
    if not file:
        raise ValidationError("No file provided")
    
    # Validate content type (preliminary check)
    if file.content_type not in ["image/jpeg", "image/png", "image/webp"]:
        raise ValidationError(
            f"Unsupported content type: {file.content_type}. "
            "Supported types: image/jpeg, image/png, image/webp"
        )
    
    # Read file content
    file_content = await file.read()
    
    # Within the event's photos, and the chapter's own limit if it has one
    if not await places_for(db, event, category.strip() if category else None, 1):
        raise HTTPException(status_code=413, detail=full_message(event, await chapter_counts(db, event_id), category))

    # Upload and process photo
    result = await photo_service.upload_photo(
        file_content=file_content,
        filename=file.filename or "unknown",
        event_id=event_id,
        skip_face_detection=skip_face_detection,
        category=category.strip() if category and category.strip() else None,
        original_bytes=original_size
    )
    
    # Commit transaction
    await db.commit()

    # Run AWS Rekognition comparison against all registered guests in this event
    await _match_new_photo(db, photo_service, event_id, result.photo_id, file_content)

    from app.services.cache import events_list_cache, event_photos_cache
    events_list_cache.invalidate(f"studio:{ctx.studio_id}")
    event_photos_cache.invalidate(str(event_id))

    # Prepare response message
    if skip_face_detection:
        message = "Photo uploaded successfully (face detection skipped for speed)"
    elif result.warning:
        message = f"Photo uploaded with warning: {result.warning}"
    elif result.face_count == 0:
        message = "Photo uploaded but no faces detected"
    elif result.face_count == 1:
        message = "Photo uploaded successfully with 1 face detected"
    else:
        message = f"Photo uploaded successfully with {result.face_count} faces detected"
    
    # Return response
    return PhotoUploadResponse(
        success=True,
        message=message,
        data=PhotoUploadData(
            photo_id=result.photo_id,
            file_path=result.file_path,
            face_count=result.face_count,
            faces_stored=result.faces_stored,
            warning=result.warning
        )
    )


@router.post(
    "/upload-batch",
    status_code=status.HTTP_201_CREATED,
    summary="Upload several photos to an event in one request",
)
async def upload_photo_batch(
    files: Annotated[list[UploadFile], File(description="Up to 25 images, already resized by the browser")],
    event_id: Annotated[int, Form()],
    category: Annotated[Optional[str], Form()] = None,
    original_sizes: Annotated[Optional[str], Form(description="Sizes in bytes before shrinking, comma-separated, in file order")] = None,
    photo_service: PhotoService = Depends(get_photo_service),
    db: AsyncSession = Depends(get_db),
    ctx: StudioContext = Depends(require_studio),
):
    """Bulk upload: one request, one ownership and storage check, one commit for
    many photos. Faces are scanned afterwards (process-faces), exactly like
    single uploads with skip_face_detection. Each photo succeeds or fails on its own."""
    if len(files) > 25:
        raise HTTPException(status_code=400, detail="Send at most 25 photos per request.")
    event = await owned_event(db, event_id, ctx)

    if server_disk_low():
        raise HTTPException(status_code=507, detail=SERVER_FULL)
    # What each photo takes from the plan: its size before the browser shrank it
    given = [int(x) for x in (original_sizes or "").split(",") if x.strip().isdigit()]
    if len(given) != len(files):
        given = [0] * len(files)
    sizes = [max(g, f.size or 0) for g, f in zip(given, files)]

    from app.models.guest import Guest
    from sqlalchemy import select, func
    has_guests = (await db.execute(select(Guest.guest_id).where(Guest.event_id == event_id).limit(1))).first() is not None

    cat = category.strip() if category and category.strip() else None

    # Already in this chapter (a retried batch, or a folder chosen again): skip, don't duplicate
    from app.models.photo import Photo
    names = [f.filename or "unknown" for f in files]
    existing = set()
    rows = await db.execute(
        select(Photo.photo_metadata["original_filename"].as_string())
        .where(Photo.event_id == event_id,
               Photo.photo_metadata["original_filename"].as_string().in_(names),
               func.coalesce(Photo.photo_metadata["category"].as_string(), "") == (cat or ""))
    )
    existing = {r[0] for r in rows}

    # Photos beyond the plan's storage, or a limit set on the event or chapter,
    # are left out; the rest go in
    space = await storage_left(db, ctx.studio, sum(s for s, n in zip(sizes, names) if n not in existing))
    places = await places_for(db, event, cat, len(set(names) - existing))
    limit_note = None

    results = []
    for f, size in zip(files, sizes):
        name = f.filename or "unknown"
        if name in existing:
            results.append({"filename": name, "ok": True, "skipped": True})
            continue
        existing.add(name)
        if f.content_type not in ("image/jpeg", "image/png", "image/webp"):
            results.append({"filename": name, "ok": False, "error": "Unsupported file type"})
            continue
        if space is not None and size > space:
            limit_note = limit_note or storage_full_message(ctx.studio)
            results.append({"filename": name, "ok": False, "over_limit": True, "error": limit_note})
            continue
        if places <= 0:
            limit_note = limit_note or full_message(event, await chapter_counts(db, event_id), cat)
            results.append({"filename": name, "ok": False, "over_limit": True, "error": limit_note})
            continue
        try:
            content = await f.read()
            async with db.begin_nested():
                r = await photo_service.upload_photo(file_content=content, filename=name, event_id=event_id,
                                                     skip_face_detection=True, category=cat, original_bytes=size)
            places -= 1
            if space is not None:
                space -= size
            results.append({"filename": name, "ok": True, "photo_id": r.photo_id, "file_path": r.file_path,
                            "_content": content if has_guests else None})
        except Exception as e:
            logger.warning(f"Batch upload: {name} failed: {e}")
            results.append({"filename": name, "ok": False, "error": str(e)[:200]})
    await db.commit()

    # Guests who registered before these photos: match them now, as single uploads do
    if has_guests:
        for r in results:
            if r.get("ok") and r.get("_content"):
                await _match_new_photo(db, photo_service, event_id, r["photo_id"], r["_content"])
    for r in results:
        r.pop("_content", None)

    from app.services.cache import events_list_cache, event_photos_cache
    events_list_cache.invalidate(f"studio:{ctx.studio_id}")
    event_photos_cache.invalidate(str(event_id))
    ok = sum(1 for r in results if r["ok"] and not r.get("skipped"))
    return {"success": True, "message": f"{ok} of {len(files)} photos uploaded",
            "data": {"results": results, "limit_message": limit_note, "quota": await event_quota(db, event)}}


@router.post(
    "/search",
    response_model=FaceSearchResponse,
    status_code=status.HTTP_200_OK,
    summary="Search for photos by face",
    description="""
    Upload a selfie to find all photos from an event containing your face.
    
    The system will:
    1. Detect the face in your selfie
    2. Generate a facial embedding
    3. Search all photos in the event for similar faces
    4. Return matching photos ordered by similarity
    
    If multiple faces are detected in the selfie, the highest-quality primary
    face is used when it is clearly larger; ambiguous group selfies are
    rejected so results are not attributed to the wrong person.
    
    Supported formats: JPEG, PNG, WEBP
    Maximum file size: 10MB
    """
)
async def search_by_face(
    selfie: Annotated[UploadFile, File(description="Selfie image to search for")],
    event_id: Annotated[int, Form(description="ID of the event to search in")],
    threshold: Annotated[Optional[float], Form(description="Minimum similarity threshold (0.0 to 1.0)", ge=0.0, le=1.0)] = None,
    photo_service: PhotoService = Depends(get_photo_service),
    db: AsyncSession = Depends(get_db),
    authorization: Annotated[Optional[str], Header()] = None
) -> FaceSearchResponse:
    """
    Search for photos containing a face similar to the uploaded selfie.

    Args:
        selfie: Uploaded selfie image
        event_id: ID of the event to search in
        threshold: Minimum similarity threshold (defaults to DEFAULT_SIMILARITY_THRESHOLD)
        photo_service: Photo service (injected)
        db: Database session (injected)
        authorization: Bearer gallery session token, scoped to event_id

    Returns:
        FaceSearchResponse with list of matching photos

    Raises:
        UnauthorizedError: If the access token is missing or invalid (401)
        ForbiddenError: If the token isn't scoped to this event (403)
        ValidationError: If selfie validation fails or no face detected (400)
        EventNotFoundError: If event doesn't exist (404)
        DatabaseError: If database operation fails (503)
    """
    verify_gallery_access(authorization, event_id)
    from app.config import get_settings
    threshold_value = (
        get_settings().DEFAULT_SIMILARITY_THRESHOLD
        if threshold is None else threshold
    )

    logger.info(
        f"Face search request: filename={selfie.filename}, event_id={event_id}, threshold={threshold_value}",
        extra={
            "uploaded_filename": selfie.filename,
            "event_id": event_id,
            "threshold": threshold_value
        }
    )
    
    # Validate file was provided
    if not selfie:
        raise ValidationError("No selfie file provided")
    
    # Validate content type (preliminary check)
    if selfie.content_type not in ["image/jpeg", "image/png", "image/webp"]:
        raise ValidationError(
            f"Unsupported content type: {selfie.content_type}. "
            "Supported types: image/jpeg, image/png, image/webp"
        )
    
    # Read file content
    selfie_content = await selfie.read()
    
    # Search for similar faces
    search_result = await photo_service.search_faces(
        selfie_content=selfie_content,
        selfie_filename=selfie.filename or "selfie",
        event_id=event_id,
        threshold=threshold_value
    )
    
    # Convert matches to response format
    matches = [
        PhotoMatch(
            photo_id=match["photo_id"],
            file_path=match["file_path"],
            embedding_id=match["embedding_id"],
            bounding_box=BoundingBox(
                x1=match["bounding_box"]["x1"],
                y1=match["bounding_box"]["y1"],
                x2=match["bounding_box"]["x2"],
                y2=match["bounding_box"]["y2"]
            ),
            confidence_score=match["confidence_score"],
            similarity_score=match["similarity_score"]
        )
        for match in search_result["matches"]
    ]
    
    # Prepare response message
    num_matches = search_result["num_matches"]
    if num_matches == 0:
        message = "No matching photos found"
    elif num_matches == 1:
        message = "Found 1 matching photo"
    else:
        message = f"Found {num_matches} matching photos"
    
    # Return response
    return FaceSearchResponse(
        success=True,
        message=message,
        data=FaceSearchData(
            matches=matches,
            num_matches=num_matches,
            query_face_confidence=search_result["query_face_confidence"],
            threshold_used=search_result["threshold_used"]
        )
    )


@router.get(
    "/event/{event_id}",
    status_code=status.HTTP_200_OK,
    summary="Get all photos from an event",
    description="Retrieve all photos belonging to a specific event for gallery display"
)
async def get_event_photos(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    authorization: Annotated[Optional[str], Header()] = None
):
    """
    Get all photos from an event.

    Args:
        event_id: ID of the event
        db: Database session
        authorization: Bearer gallery session token, scoped to event_id

    Returns:
        List of photos with metadata

    Raises:
        UnauthorizedError: If the access token is missing or invalid (401)
        ForbiddenError: If the token isn't scoped to this event (403)
    """
    verify_gallery_access(authorization, event_id)

    from app.repositories import PhotoRepository
    from app.services.cache import event_photos_cache

    cache_key = str(event_id)
    cached = event_photos_cache.get(cache_key)
    if cached is not None:
        return cached

    photo_repo = PhotoRepository(db)

    # Verify event exists
    await photo_repo.verify_event_exists(event_id)

    # Get all photos for this event
    from sqlalchemy import select
    from app.models.photo import Photo

    result = await db.execute(
        select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).where(Photo.event_id == event_id).order_by(Photo.uploaded_at.desc())
    )
    photos = result.scalars().all()

    response = {
        "success": True,
        "message": f"Retrieved {len(photos)} photos",
        "data": {
            "event_id": event_id,
            "photos": [
                {
                    "photo_id": photo.photo_id,
                    "file_path": photo.file_path,
                    "photo_metadata": photo.photo_metadata,
                    "uploaded_at": photo.uploaded_at.isoformat()
                }
                for photo in photos
            ]
        }
    }
    event_photos_cache.set(cache_key, response)
    return response


# --- Studio photo management ------------------------------------------------

from pydantic import BaseModel, Field as PydField
from typing import List as _List


class BulkCategoryUpdate(BaseModel):
    photo_ids: _List[int] = PydField(..., min_length=1, max_length=2000)
    category: Optional[str] = PydField(None, max_length=100)


class BulkDelete(BaseModel):
    photo_ids: _List[int] = PydField(..., min_length=1, max_length=2000)


def _delete_stored_file(file_path: str) -> bool:
    """Remove a photo's image from R2 or local storage. Never raises."""
    from urllib.parse import urlparse
    from app.config import get_settings
    try:
        if get_settings().STORAGE_TYPE == 'r2':
            from app.services.r2_storage import get_r2_storage_service
            key = urlparse(file_path).path.lstrip('/')
            return bool(get_r2_storage_service().delete_file(key))
        return bool(FileStorageService().delete_file(file_path))
    except Exception as e:
        logger.warning(f"Failed to delete stored file {file_path}: {e}")
        return False


@router.post(
    "/bulk-category",
    status_code=status.HTTP_200_OK,
    summary="Move photos to a chapter",
)
async def bulk_set_category(body: BulkCategoryUpdate, db: AsyncSession = Depends(get_db), ctx: StudioContext = Depends(require_studio)):
    from sqlalchemy import select
    from app.models.photo import Photo
    from app.models.event import Event
    from app.services.cache import event_photos_cache

    category = (body.category or '').strip() or None
    photos = (await db.execute(select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).join(Event, Event.event_id == Photo.event_id).where(Photo.photo_id.in_(body.photo_ids), Event.studio_id == ctx.studio_id))).scalars().all()

    # The chapter must have places for the photos that aren't in it yet
    if category:
        coming: dict = {}
        for p in photos:
            if top_chapter((p.photo_metadata or {}).get("category")) != top_chapter(category):
                coming[p.event_id] = coming.get(p.event_id, 0) + 1
        for ev in (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id.in_(coming)))).scalars().all():
            n = coming[ev.event_id]
            if await places_for(db, ev, category, n, moving=True) < n:
                cap = ev.chapter_limits[top_chapter(category)]
                left = max(0, cap - (await chapter_counts(db, ev.event_id)).get(top_chapter(category), 0))
                raise HTTPException(status_code=409, detail=(
                    f"{top_chapter(category)} has room for {left:,} more photos (limit {cap:,}), and you chose {n:,}. "
                    "Raise its limit in the photo counter, or move fewer."))

    event_ids = set()
    for p in photos:
        meta = dict(p.photo_metadata or {})
        meta["category"] = category
        p.photo_metadata = meta
        event_ids.add(p.event_id)

    # Make sure the chapter exists in each event's ordered list
    if category:
        for ev in (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id.in_(event_ids)))).scalars().all():
            cats = list(ev.categories or [])
            if category not in cats:
                ev.categories = cats + [category]

    await db.commit()
    for eid in event_ids:
        event_photos_cache.invalidate(str(eid))

    return {"success": True, "message": f"Moved {len(photos)} photo(s)", "data": {"updated": len(photos)}}


@router.post(
    "/{photo_id}/chapter-cover",
    status_code=status.HTTP_200_OK,
    summary="Use this photo as the cover card of its chapter",
)
async def set_chapter_cover(photo_id: int, db: AsyncSession = Depends(get_db), ctx: StudioContext = Depends(require_studio)):
    from sqlalchemy import select
    from app.models.photo import Photo
    from app.services.cache import event_photos_cache

    from app.models.event import Event
    photo = (await db.execute(
        select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event))
        .join(Event, Event.event_id == Photo.event_id)
        .where(Photo.photo_id == photo_id, Event.studio_id == ctx.studio_id)
    )).scalar_one_or_none()
    if photo is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    category = (photo.photo_metadata or {}).get("category")
    if not category:
        raise HTTPException(status_code=400, detail="Put this photo in a chapter first")

    # One cover per chapter: clear the flag on the chapter's other photos
    siblings = (await db.execute(
        select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).where(Photo.event_id == photo.event_id)
    )).scalars().all()
    for p in siblings:
        meta = dict(p.photo_metadata or {})
        if meta.get("category") != category:
            continue
        if p.photo_id == photo_id:
            meta["chapter_cover"] = True
        elif meta.pop("chapter_cover", None) is None:
            continue
        p.photo_metadata = meta

    await db.commit()
    event_photos_cache.invalidate(str(photo.event_id))
    return {"success": True, "message": f"Cover set for {category}", "data": {"photo_id": photo_id, "category": category}}


@router.post(
    "/bulk-delete",
    status_code=status.HTTP_200_OK,
    summary="Delete photos permanently (DB rows, face data, guest matches and stored files)",
)
async def bulk_delete_photos(body: BulkDelete, db: AsyncSession = Depends(get_db), ctx: StudioContext = Depends(require_studio)):
    import asyncio
    from sqlalchemy import select, delete
    from app.models.photo import Photo
    from app.models.event import Event
    from app.models.guest_match import GuestMatch
    from app.services.cache import event_photos_cache, events_list_cache

    photos = (await db.execute(select(Photo).options(noload(Photo.face_embeddings), noload(Photo.event)).join(Event, Event.event_id == Photo.event_id).where(Photo.photo_id.in_(body.photo_ids), Event.studio_id == ctx.studio_id))).scalars().all()
    ids = [p.photo_id for p in photos]
    paths = [p.file_path for p in photos]
    event_ids = {p.event_id for p in photos}

    # Clear the album cover if it points at a photo being removed. The cover
    # may be stored as the browser URL (/storage/<path> or a full URL), so
    # match on the stored path as a suffix too.
    def _is_cover(cover: str) -> bool:
        return any(cover == fp or cover.endswith('/' + fp.lstrip('/')) for fp in paths)

    for ev in (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id.in_(event_ids)))).scalars().all():
        if ev.cover_url and _is_cover(ev.cover_url):
            ev.cover_url = None

    if ids:
        await db.execute(delete(GuestMatch).where(GuestMatch.photo_id.in_(ids)))
    for p in photos:
        await db.delete(p)
    await db.commit()

    files_deleted = sum(await asyncio.gather(*[asyncio.to_thread(_delete_stored_file, fp) for fp in paths]))

    events_list_cache.invalidate(f"studio:{ctx.studio_id}")
    for eid in event_ids:
        event_photos_cache.invalidate(str(eid))

    return {
        "success": True,
        "message": f"Deleted {len(photos)} photo(s)",
        "data": {"deleted": len(photos), "files_deleted": files_deleted},
    }
