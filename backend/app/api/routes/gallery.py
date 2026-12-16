"""
Gallery access API routes.

Guests unlock a wedding gallery with an Event Code + Password instead of
creating an account. A successful unlock returns a session token scoped
to that one event.
"""

import logging

import os

from fastapi import APIRouter, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import noload
from pydantic import BaseModel, Field

from app.database import async_session_maker
from app.models.event import Event
from app.models.photo import Photo
from app.services.auth import verify_password, create_gallery_token
from app.exceptions import ValidationError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/gallery", tags=["gallery"])


class GalleryAccessRequest(BaseModel):
    """Request model for unlocking a gallery."""
    access_code: str = Field(..., min_length=1, max_length=12)
    password: str = Field(..., min_length=1, max_length=64)


@router.post(
    "/access",
    status_code=status.HTTP_200_OK,
    summary="Unlock a private wedding gallery",
    description="Exchange an Event Code + Password for a session token scoped to that event"
)
async def access_gallery(request: GalleryAccessRequest, response: Response, http_request: Request):
    """
    Verify an event access code + password and issue a session token.

    Args:
        request: Access code and password submitted by the guest

    Returns:
        Session token plus enough event info to render the gallery hero

    Raises:
        ValidationError: If the code/password combination is invalid
    """
    # Codes are generated uppercase; normalize input so guests aren't
    # tripped up by case.
    access_code = request.access_code.strip().upper()

    async with async_session_maker() as db:
        result = await db.execute(
            select(Event).options(noload(Event.photos)).where(Event.access_code == access_code)
        )
        event = result.scalar_one_or_none()

        # Same error for "code not found" and "wrong password" - don't
        # reveal which part was wrong.
        if not event or not verify_password(request.password, event.password_hash):
            logger.warning(f"Failed gallery access attempt for code={access_code}")
            raise ValidationError("Incorrect event code or password")

        logger.info(f"Gallery unlocked: event_id={event.event_id}, name={event.name}")
        payload = await _album_payload(db, event)
        _set_gallery_cookie(response, http_request, payload["data"]["token"])
        return payload


def _set_gallery_cookie(response: Response, http_request: Request, token: str) -> None:
    # Let same-origin <img> requests load local files without exposing the
    # gallery token in a URL. The API still requires the Bearer token.
    response.set_cookie(
        "dg_gallery_access",
        token,
        max_age=30 * 24 * 60 * 60,
        secure=http_request.url.scheme == "https" or bool(os.environ.get("RAILWAY_ENVIRONMENT")),
        httponly=True,
        samesite="strict",
        path="/",
    )


async def _album_payload(db, event: Event) -> dict:
    """Session token + everything the album cover needs."""
    from sqlalchemy import func

    photo_count = (await db.execute(
        select(func.count(Photo.photo_id)).where(Photo.event_id == event.event_id)
    )).scalar_one()

    cover = event.cover_url
    if not cover:
        cover = (await db.execute(
            select(Photo.file_path).where(Photo.event_id == event.event_id)
            .order_by(Photo.uploaded_at.asc()).limit(1)
        )).scalar_one_or_none()

    # The album is themed with its own studio's branding
    from app.models.studio import Studio
    studio = await db.get(Studio, event.studio_id)

    return {
        "success": True,
        "message": "Gallery unlocked successfully",
        "data": {
            "studio": studio.branding() if studio else None,
            "token": create_gallery_token(event.event_id),
            "event_id": event.event_id,
            "name": event.name,
            "event_date": event.event_date.isoformat() if event.event_date else None,
            "venue": event.venue,
            "share_slug": event.share_slug,
            "categories": event.categories or [],
            "photo_count": photo_count,
            "cover_photo": cover,
        }
    }


@router.get(
    "/link/{share_slug}",
    status_code=status.HTTP_200_OK,
    summary="Open an album from its client share link",
    description="The share link itself is the credential - returns a session token scoped to the event."
)
async def open_shared_gallery(share_slug: str, response: Response, http_request: Request):
    async with async_session_maker() as db:
        event = (await db.execute(
            select(Event).options(noload(Event.photos)).where(Event.share_slug == share_slug.strip())
        )).scalar_one_or_none()

        if not event:
            raise ValidationError("This album link is not valid. Ask your photographer for a new one.")

        logger.info(f"Album opened via share link: event_id={event.event_id}")
        payload = await _album_payload(db, event)
        _set_gallery_cookie(response, http_request, payload["data"]["token"])
        return payload


@router.get(
    "/legacy/{access_code}",
    status_code=status.HTTP_200_OK,
    summary="Forward an old QR-code invite to its album",
    description="Old invite QR codes carry only an event code. Returns that one event's share link, nothing else."
)
async def legacy_invite(access_code: str):
    code = access_code.strip().upper()
    async with async_session_maker() as db:
        event = (await db.execute(
            select(Event).options(noload(Event.photos)).where(func.upper(Event.access_code) == code)
        )).scalar_one_or_none()
    if not event or not event.share_slug:
        raise ValidationError("This invite is not valid. Ask your photographer for the album link.")
    from app.models.studio import Studio
    async with async_session_maker() as db:
        studio = await db.get(Studio, event.studio_id)
    return {"success": True, "data": {"share_slug": event.share_slug, "studio_slug": studio.slug if studio else None}}


# --- Album downloads ---------------------------------------------------------
#
# GET /api/gallery/download?event_id=..&token=..[&ids=1,2,3][&chapter=Haldi]
#
# Streams one ZIP straight to the browser while photos are still being
# fetched, so the download starts immediately even for a 1,000-photo album.
# Photos go into one folder per chapter, in album order. The token is the
# same event-scoped gallery token the album uses; it travels in the query
# string because this is a plain browser download, not an XHR.

import asyncio
import queue
import re
import threading
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from typing import Optional
from urllib.parse import quote

from fastapi.responses import StreamingResponse

from app.services.auth import verify_gallery_access


def _safe_name(text: str, fallback: str = "album") -> str:
    cleaned = re.sub(r'[\\/:*?"<>|]+', "", text or "").strip()
    return cleaned[:80] or fallback


def _read_photo_bytes(file_path: str) -> Optional[bytes]:
    try:
        if file_path.startswith(("http://", "https://")):
            req = urllib.request.Request(file_path, headers={"User-Agent": "digital-album/1.0"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                return resp.read()
        from app.services.file_storage import FileStorageService
        path = FileStorageService().get_full_path(file_path.split("/storage/", 1)[-1])
        return path.read_bytes() if path.is_file() else None
    except Exception as e:  # one bad photo shouldn't break the whole download
        logger.warning(f"Download: could not read {file_path}: {e}")
        return None


class _QueueWriter:
    """File-like object that hands each chunk zipfile writes to a queue."""

    def __init__(self, q: "queue.Queue", cancelled: threading.Event):
        self.q = q
        self.cancelled = cancelled

    def write(self, data) -> int:
        if self.cancelled.is_set():
            raise IOError("download cancelled")
        self.q.put(bytes(data), timeout=120)
        return len(data)

    def flush(self) -> None:
        pass


def _build_zip(entries, q: "queue.Queue", cancelled: threading.Event) -> None:
    try:
        with zipfile.ZipFile(_QueueWriter(q, cancelled), mode="w", compression=zipfile.ZIP_STORED) as zf:
            with ThreadPoolExecutor(max_workers=6) as pool:
                # map() keeps album order while fetching six photos at a time
                for (arcname, _), data in zip(entries, pool.map(lambda e: _read_photo_bytes(e[1]), entries)):
                    if cancelled.is_set():
                        return
                    if data:
                        zf.writestr(zipfile.ZipInfo(arcname, date_time=(2026, 1, 1, 0, 0, 0)), data)
    except Exception as e:
        logger.warning(f"Album ZIP stopped: {e}")
    finally:
        try:
            q.put(None, timeout=5)
        except Exception:
            pass


@router.get(
    "/download",
    summary="Download album photos as one ZIP",
    description="All photos, a chapter, or a chosen set (e.g. favourites), streamed as a ZIP.",
)
async def download_album(
    event_id: int,
    token: str,
    ids: Optional[str] = None,
    chapter: Optional[str] = None,
):
    verify_gallery_access(f"Bearer {token}", event_id)

    wanted = None
    if ids:
        wanted = {int(x) for x in ids.split(",") if x.strip().isdigit()}
        if not wanted:
            raise ValidationError("No photos selected to download.")

    async with async_session_maker() as db:
        event = (await db.execute(
            select(Event).options(noload(Event.photos)).where(Event.event_id == event_id)
        )).scalar_one_or_none()
        if not event:
            raise ValidationError("This album no longer exists.")
        query = select(Photo.photo_id, Photo.file_path, Photo.photo_metadata).where(Photo.event_id == event_id)
        if wanted:
            query = query.where(Photo.photo_id.in_(wanted))
        rows = (await db.execute(query.order_by(Photo.photo_id.asc()))).all()

    order = list(event.categories or [])
    groups: dict = {}
    for photo_id, file_path, meta in rows:
        cat = (meta or {}).get("category") or "Photos"
        # A chapter includes its sub-chapters ("Muhurtham / Rituals")
        if chapter and cat != chapter and not cat.startswith(chapter + " / "):
            continue
        groups.setdefault(cat, []).append((photo_id, file_path))
    if not groups:
        raise ValidationError("There are no photos to download here yet.")

    names = [c for c in order if c in groups] + [c for c in groups if c not in order]
    # Sub-chapters ("Muhurtham / Rituals") become folders inside their chapter's
    # folder and share its number; chapters keep the album's order.
    tops = []
    for c in names:
        t = c.split(" / ")[0]
        if t not in tops:
            tops.append(t)
    names.sort(key=lambda c: (tops.index(c.split(" / ")[0]), c != c.split(" / ")[0]))
    album = _safe_name(event.name)
    single_folder = len(names) == 1
    entries = []
    for cat in names:
        top, _, sub = cat.partition(" / ")
        n = tops.index(top) + 1
        folder = "" if single_folder else f"{n:02d} {_safe_name(top, 'Photos')}/" + (f"{_safe_name(sub, 'Photos')}/" if sub else "")
        for i, (photo_id, file_path) in enumerate(groups[cat], start=1):
            ext = (file_path.split("?")[0].rsplit(".", 1)[-1] or "jpg").lower()[:5]
            entries.append((f"{album}/{folder}{album} {n:02d}-{i:04d}.{ext}", file_path))

    # One photo: send the image itself rather than a one-file ZIP
    if wanted and len(entries) == 1:
        arcname, file_path = entries[0]
        data = await asyncio.to_thread(_read_photo_bytes, file_path)
        if not data:
            raise ValidationError("This photo couldn't be downloaded right now. Try again in a moment.")
        # Keep the photo's own name (e.g. "Ramya & Lathendra - IMG_3942.jpg"), so each
        # download is a different file - phones otherwise ask "download again?"
        from urllib.parse import unquote
        original = unquote(file_path.split("?")[0].rsplit("/", 1)[-1]) or arcname.rsplit("/", 1)[-1]
        fname = f"{album} - {original}"
        ext = fname.rsplit(".", 1)[-1].lower()
        mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(ext, "application/octet-stream")
        ascii_fname = re.sub(r"\s+", " ", re.sub(r"[^A-Za-z0-9 ._-]+", "", fname)).strip() or f"photo.{ext}"
        return Response(
            content=data,
            media_type=mime,
            headers={
                "Content-Disposition": f"attachment; filename=\"{ascii_fname}\"; filename*=UTF-8''{quote(fname)}",
                "Cache-Control": "no-store",
            },
        )

    label = album
    if chapter:
        label = f"{album} - {_safe_name(chapter.replace(' / ', ' - '))}"
    elif wanted:
        label = f"{album} - {len(entries)} Favourites"

    q: "queue.Queue" = queue.Queue(maxsize=32)
    cancelled = threading.Event()
    threading.Thread(target=_build_zip, args=(entries, q, cancelled), daemon=True).start()

    async def stream():
        try:
            while True:
                chunk = await asyncio.to_thread(q.get)
                if chunk is None:
                    break
                yield chunk
        finally:
            cancelled.set()

    logger.info(f"Album download: event_id={event_id}, photos={len(entries)}, label={label}")
    ascii_name = re.sub(r"[^A-Za-z0-9 ._-]+", "", label).strip() or "album"
    return StreamingResponse(
        stream(),
        media_type="application/zip",
        headers={
            "Content-Disposition": f"attachment; filename=\"{ascii_name}.zip\"; filename*=UTF-8''{quote(label)}.zip",
            "Cache-Control": "no-store",
        },
    )
