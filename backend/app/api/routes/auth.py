"""Sign in / sign out / who am I - for studio accounts and the platform owner."""

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.studio import Studio, StudioUser
from app.services.auth import verify_password
from app.services.sessions import (
    COOKIE_NAME, SESSION_HOURS, login_throttle, make_session_token, read_session_token,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Compared against when the email is unknown, so a wrong email and a wrong
# password take the same time.
_dummy_hash = None


def _dummy() -> str:
    global _dummy_hash
    if _dummy_hash is None:
        from app.services.auth import hash_password
        _dummy_hash = hash_password("mad-album-no-such-user")
    return _dummy_hash


class LoginBody(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=1, max_length=200)


def set_session_cookie(response: Response, request: Request, user: StudioUser) -> None:
    import os
    secure = request.url.scheme == "https" or os.environ.get("APP_ENV", "").lower() == "production"
    response.set_cookie(
        COOKIE_NAME,
        make_session_token(user.user_id, user.role, user.studio_id, user.session_version),
        max_age=SESSION_HOURS * 3600,
        httponly=True,
        secure=secure,
        samesite="lax",
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/")


def home_for(user: StudioUser) -> str:
    return "/platform" if user.role == "owner" else "/admin"


@router.post("/login")
async def login(body: LoginBody, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    email = body.email.strip().lower()
    ip = request.client.host if request.client else ""
    if login_throttle.blocked(f"e:{email}", f"ip:{ip}"):
        return Response('{"detail":"Too many attempts. Try again in 15 minutes."}', status_code=429,
                        media_type="application/json")

    user = (await db.execute(select(StudioUser).where(func.lower(StudioUser.email) == email))).scalar_one_or_none()
    ok = verify_password(body.password, user.password_hash if user else _dummy()) and bool(user)

    if ok and user.is_active and user.role == "studio":
        studio = await db.get(Studio, user.studio_id)
        if not studio or studio.status != "active":
            return Response('{"detail":"This studio account is paused. Please contact MadTech."}',
                            status_code=403, media_type="application/json")

    if not ok or not user.is_active:
        login_throttle.fail(f"e:{email}", f"ip:{ip}")
        await asyncio.sleep(1.0)
        return Response('{"detail":"Email or password is incorrect."}', status_code=401,
                        media_type="application/json")

    login_throttle.clear(f"e:{email}")
    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()
    set_session_cookie(response, request, user)
    return {"success": True, "data": {"role": user.role, "redirect": home_for(user)}}


@router.post("/logout")
async def logout(response: Response):
    clear_session_cookie(response)
    return {"success": True}


@router.get("/logout-redirect", include_in_schema=False)
async def logout_redirect():
    response = RedirectResponse("/login", status_code=303)
    clear_session_cookie(response)
    return response


@router.get("/me")
async def me(request: Request, db: AsyncSession = Depends(get_db)):
    """Who is signed in (or null). Public, so the login page can redirect."""
    session = read_session_token(request.cookies.get(COOKIE_NAME, ""))
    user = await db.get(StudioUser, session.user_id) if session else None
    if not user or not user.is_active or user.session_version != session.version:
        return {"success": True, "data": None}
    data = {"email": user.email, "name": user.name, "role": user.role, "home": home_for(user)}
    if user.role == "studio":
        studio = await db.get(Studio, user.studio_id)
        if not studio or studio.status != "active":
            return {"success": True, "data": None}
        data["studio"] = studio.branding()
    return {"success": True, "data": data}
