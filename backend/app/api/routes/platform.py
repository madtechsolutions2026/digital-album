"""
Mad Album owner panel (MadTech only): create, pause and look after studios.

The owner sees each studio's usage but never its photos or albums.
"""

import secrets
import string
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import noload

from app.api.deps import require_owner
from app.database import get_db
from app.models.event import Event
from app.models.photo import Photo
from app.models.studio import Studio, StudioUser
from app.services.auth import hash_password
from app.services.cache import events_list_cache
from app.services.sessions import valid_slug
from app.services.studio_usage import usage_by_studio

router = APIRouter(prefix="/api/platform", tags=["platform"], dependencies=[Depends(require_owner)])

DEFAULT_THEME = {"ink": "#1e1813", "accent": "#c6a15b", "paper": "#fdf8f3"}
_PW_ALPHABET = string.ascii_letters + string.digits


def new_password() -> str:
    """14 characters, readable enough to send on WhatsApp once."""
    return "".join(secrets.choice(_PW_ALPHABET) for _ in range(14))


class StudioCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str = Field(..., min_length=3, max_length=40)
    email: str = Field(..., min_length=5, max_length=254)
    contact_name: Optional[str] = Field(None, max_length=120)
    storage_limit_mb: int = Field(102_400, ge=0, le=10_000_000)
    notes: Optional[str] = Field(None, max_length=1000)

    @field_validator("slug")
    @classmethod
    def slug_ok(cls, v: str) -> str:
        v = v.strip().lower()
        if not valid_slug(v):
            raise ValueError("Use 3-40 lowercase letters, digits or hyphens (e.g. shootatsight); some words are reserved.")
        return v

    @field_validator("email")
    @classmethod
    def email_ok(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return v


class StudioUpdate(BaseModel):
    status: Optional[str] = None
    storage_limit_mb: Optional[int] = Field(None, ge=0, le=10_000_000)
    notes: Optional[str] = Field(None, max_length=1000)
    name: Optional[str] = Field(None, min_length=2, max_length=120)

    @field_validator("status")
    @classmethod
    def status_ok(cls, v):
        if v is not None and v not in ("active", "paused"):
            raise ValueError("status must be active or paused")
        return v


class EventLimit(BaseModel):
    photo_limit: int = Field(..., ge=0, le=1_000_000)  # 0 = no limit


async def _studio_row(db: AsyncSession, s: Studio, usage: dict) -> dict:
    users = (await db.execute(select(StudioUser).where(StudioUser.studio_id == s.studio_id))).scalars().all()
    u = usage.get(s.studio_id, {"events": 0, "photos": 0, "bytes": 0, "disk_bytes": 0})
    return {
        "studio_id": s.studio_id,
        "slug": s.slug,
        "name": s.name,
        "logo": s.logo_url or "",
        "status": s.status,
        "storage_limit_mb": s.storage_limit_mb,
        "notes": s.notes or "",
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "logins": [{"email": x.email, "name": x.name, "last_login_at": x.last_login_at.isoformat() if x.last_login_at else None} for x in users],
        "usage": u,
    }


@router.get("/studios")
async def list_studios(db: AsyncSession = Depends(get_db)):
    studios = (await db.execute(select(Studio).order_by(Studio.created_at.desc()))).scalars().all()
    usage = await usage_by_studio(db)
    return {"success": True, "data": [await _studio_row(db, s, usage) for s in studios]}


@router.post("/studios", status_code=201)
async def create_studio(body: StudioCreate, db: AsyncSession = Depends(get_db)):
    if (await db.execute(select(Studio).where(Studio.slug == body.slug))).scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"The link name '{body.slug}' is taken.")
    if (await db.execute(select(StudioUser).where(func.lower(StudioUser.email) == body.email))).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="That email already has a Mad Album login.")

    studio = Studio(slug=body.slug, name=body.name.strip(), theme=dict(DEFAULT_THEME), contact={"email": body.email},
                    storage_limit_mb=body.storage_limit_mb, notes=body.notes, status="active")
    db.add(studio)
    await db.flush()
    password = new_password()
    db.add(StudioUser(studio_id=studio.studio_id, email=body.email, name=body.contact_name,
                      password_hash=hash_password(password), role="studio"))
    await db.commit()
    await db.refresh(studio)
    row = await _studio_row(db, studio, {})
    # The password is shown once; only its hash is stored.
    return {"success": True, "data": {**row, "login": {"email": body.email, "password": password}}}


@router.patch("/studios/{studio_id}")
async def update_studio(studio_id: int, body: StudioUpdate, db: AsyncSession = Depends(get_db)):
    studio = await db.get(Studio, studio_id)
    if not studio:
        raise HTTPException(status_code=404, detail="Studio not found.")
    for field in ("status", "storage_limit_mb", "notes", "name"):
        val = getattr(body, field)
        if val is not None:
            setattr(studio, field, val)
    await db.commit()
    return {"success": True, "data": await _studio_row(db, studio, await usage_by_studio(db, studio_id))}


@router.get("/studios/{studio_id}/events")
async def studio_events(studio_id: int, db: AsyncSession = Depends(get_db)):
    """Each event's photo count and allowance, to add photos a studio has paid for."""
    rows = (await db.execute(
        select(Event.event_id, Event.name, Event.event_date, Event.photo_limit, func.count(Photo.photo_id))
        .outerjoin(Photo, Photo.event_id == Event.event_id)
        .where(Event.studio_id == studio_id).group_by(Event.event_id).order_by(Event.created_at.desc())
    )).all()
    return {"success": True, "data": [
        {"event_id": i, "name": n, "event_date": d.date().isoformat() if d else None, "photo_limit": lim, "photos": c}
        for i, n, d, lim, c in rows]}


@router.patch("/events/{event_id}")
async def set_event_photo_limit(event_id: int, body: EventLimit, db: AsyncSession = Depends(get_db)):
    event = (await db.execute(select(Event).options(noload(Event.photos)).where(Event.event_id == event_id))).scalar_one_or_none()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found.")
    planned = sum((event.chapter_limits or {}).values())
    if body.photo_limit and body.photo_limit < planned:
        raise HTTPException(status_code=400, detail=f"The studio has split {planned:,} photos between its chapters. "
                                                    "Ask them to lower those limits first.")
    event.photo_limit = body.photo_limit
    await db.commit()
    events_list_cache.invalidate(f"studio:{event.studio_id}")
    return {"success": True, "data": {"event_id": event_id, "photo_limit": event.photo_limit}}


@router.post("/studios/{studio_id}/reset-password")
async def reset_password(studio_id: int, db: AsyncSession = Depends(get_db)):
    user = (await db.execute(
        select(StudioUser).where(StudioUser.studio_id == studio_id).order_by(StudioUser.user_id)
    )).scalars().first()
    if not user:
        raise HTTPException(status_code=404, detail="This studio has no login.")
    password = new_password()
    user.password_hash = hash_password(password)
    user.session_version += 1
    await db.commit()
    return {"success": True, "data": {"email": user.email, "password": password}}
