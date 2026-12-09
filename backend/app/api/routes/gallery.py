"""
Gallery access API routes.

Guests unlock a wedding gallery with an Event Code + Password instead of
creating an account. A successful unlock returns a session token scoped
to that one event.
"""

import logging

import os

from fastapi import APIRouter, Request, Response, status
from sqlalchemy import select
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
            select(Event).where(Event.access_code == access_code)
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

    return {
        "success": True,
        "message": "Gallery unlocked successfully",
        "data": {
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
            select(Event).where(Event.share_slug == share_slug.strip())
        )).scalar_one_or_none()

        if not event:
            raise ValidationError("This album link is not valid. Ask your photographer for a new one.")

        logger.info(f"Album opened via share link: event_id={event.event_id}")
        payload = await _album_payload(db, event)
        _set_gallery_cookie(response, http_request, payload["data"]["token"])
        return payload
