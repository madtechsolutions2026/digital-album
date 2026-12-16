"""The signed-in studio's own account: branding, logo, password, usage."""

import io
import os
import re
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import StudioContext, require_studio
from app.api.routes.auth import set_session_cookie
from app.config import get_settings
from app.database import get_db
from app.services.auth import hash_password, verify_password
from app.services.studio_usage import studio_usage

router = APIRouter(prefix="/api/studio", tags=["studio"])

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
CONTACT_KEYS = ("whatsapp", "phone", "email", "instagram", "website", "contactPage")


class Theme(BaseModel):
    ink: str = Field(..., description="Dark brand colour: headings, buttons")
    accent: str = Field(..., description="Highlight colour: lines, badges, links")
    paper: str = Field(..., description="Background colour")

    @field_validator("ink", "accent", "paper")
    @classmethod
    def hex_colour(cls, v: str) -> str:
        if not HEX.match(v or ""):
            raise ValueError("Colours must look like #1e1813")
        return v.lower()


class BrandingUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    tagline: Optional[str] = Field(None, max_length=200)
    theme: Optional[Theme] = None
    contact: Optional[dict] = None

    @field_validator("contact")
    @classmethod
    def clean_contact(cls, v):
        if v is None:
            return v
        out = {}
        for k in CONTACT_KEYS:
            val = str(v.get(k) or "").strip()[:300]
            if k in ("website", "contactPage") and val and not val.startswith("https://"):
                if val.startswith("http://"):
                    val = "https://" + val[len("http://"):]
                else:
                    val = "https://" + val
            if k == "whatsapp":
                val = re.sub(r"\D", "", val)
            if k == "instagram":
                val = val.lstrip("@").split("/")[-1]
            out[k] = val
        return out


class PasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=200)
    new_password: str = Field(..., min_length=10, max_length=200)


async def _studio_payload(db: AsyncSession, ctx: StudioContext) -> dict:
    usage = await studio_usage(db, ctx.studio_id)
    return {
        "user": {"email": ctx.user.email, "name": ctx.user.name},
        "studio": {
            **ctx.studio.branding(),
            "status": ctx.studio.status,
            "storage_limit_mb": ctx.studio.storage_limit_mb,
        },
        "usage": usage,
    }


@router.get("/me")
async def me(ctx: StudioContext = Depends(require_studio), db: AsyncSession = Depends(get_db)):
    return {"success": True, "data": await _studio_payload(db, ctx)}


@router.patch("/branding")
async def update_branding(body: BrandingUpdate, ctx: StudioContext = Depends(require_studio),
                          db: AsyncSession = Depends(get_db)):
    studio = ctx.studio
    if body.name is not None:
        studio.name = body.name.strip()
    if body.tagline is not None:
        studio.tagline = body.tagline.strip()
    if body.theme is not None:
        studio.theme = body.theme.model_dump()
    if body.contact is not None:
        studio.contact = body.contact
    await db.commit()
    await db.refresh(studio)
    return {"success": True, "data": await _studio_payload(db, ctx)}


@router.post("/logo")
async def upload_logo(file: UploadFile = File(...), ctx: StudioContext = Depends(require_studio),
                      db: AsyncSession = Depends(get_db)):
    from PIL import Image, UnidentifiedImageError

    raw = await file.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Logo must be under 5 MB.")
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="Please upload a PNG, JPG or WebP image.")
    if img.format not in ("PNG", "JPEG", "WEBP"):
        raise HTTPException(status_code=400, detail="Please upload a PNG, JPG or WebP image.")

    img = img.convert("RGBA")
    img.thumbnail((800, 800))
    folder = os.path.join(get_settings().STORAGE_PATH, "studios", str(ctx.studio_id))
    if not os.path.isabs(folder):
        folder = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), folder)
    os.makedirs(folder, exist_ok=True)
    name = f"logo-{secrets.token_hex(6)}.webp"
    img.save(os.path.join(folder, name), "WEBP", quality=90)

    ctx.studio.logo_url = f"/storage/studios/{ctx.studio_id}/{name}"
    await db.commit()
    return {"success": True, "data": {"logo": ctx.studio.logo_url}}


@router.post("/password")
async def change_password(body: PasswordChange, request: Request, response: Response,
                          ctx: StudioContext = Depends(require_studio), db: AsyncSession = Depends(get_db)):
    if not verify_password(body.current_password, ctx.user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    ctx.user.password_hash = hash_password(body.new_password)
    ctx.user.session_version += 1  # signs out every other device
    await db.commit()
    set_session_cookie(response, request, ctx.user)
    return {"success": True}
