"""
Studios register themselves: fill in the form, get a 6-digit code by email,
enter it, and the studio exists and is signed in.

The answer to the form is the same whether or not the email already has an
account (that person gets a "you already have an account" email instead), so
nobody can use it to look up who is a customer.

A code works only together with the token given to the browser that filled in
the form. Otherwise someone could register your email with their own password
and have you confirm it with the code you receive.
"""

import asyncio
import hashlib
import hmac
import os
import re
import secrets
import time
import unicodedata
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.auth import home_for, set_session_cookie
from app.api.routes.platform import DEFAULT_THEME
from app.config import get_settings
from app.database import get_db
from app.models.studio import PendingSignup, Studio, StudioUser
from app.services.auth import hash_password
from app.services.mailer import mail_ready, send_already_registered, send_signup_code, tell_owner_new_studio
from app.services.sessions import valid_slug
from app.services.studio_usage import plan_size

router = APIRouter(prefix="/api/auth/register", tags=["auth"])

CODE_MINUTES = 10
MAX_ATTEMPTS = 5
RESEND_SECONDS = 60
EMAIL_RE = re.compile(r"^[^@\s<>,;:\"()\[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$")
WRONG = "That code is not right, or it has expired. Check the newest email, or send a new code."


def trial_mb() -> int:
    return int(os.environ.get("SIGNUP_STORAGE_MB", "5120"))


class RateLimit:
    """At most `limit` hits per key in `window` seconds."""

    def __init__(self, limit: int, window: int):
        self.limit, self.window = limit, window
        self._hits: dict[str, deque] = defaultdict(deque)

    def hit(self, key: str) -> bool:
        """Counts this request; False when it is one too many."""
        now = time.monotonic()
        if len(self._hits) > 5000:
            self._hits = defaultdict(deque, {k: q for k, q in self._hits.items() if q and q[-1] > now - self.window})
        q = self._hits[key]
        while q and q[0] < now - self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True


codes_per_ip = RateLimit(10, 3600)
codes_per_email = RateLimit(5, 3600)
# Gmail allows about 500 messages a day; keep room for MadTech's own mail
codes_per_day = RateLimit(300, 86400)
tries_per_ip = RateLimit(40, 3600)


class RegisterBody(BaseModel):
    studio_name: str = Field(..., min_length=2, max_length=120)
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=10, max_length=200)
    accept_terms: bool

    @field_validator("studio_name", "name")
    @classmethod
    def clean(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Please enter at least 2 characters.")
        return v

    @field_validator("email")
    @classmethod
    def email_ok(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("Enter a valid email address.")
        return v

    @field_validator("accept_terms")
    @classmethod
    def accepted(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Please accept the Terms and Privacy policy.")
        return v


class EmailBody(BaseModel):
    email: str = Field(..., max_length=254)
    token: str = Field(..., min_length=20, max_length=100)

    @field_validator("email")
    @classmethod
    def lower(cls, v: str) -> str:
        return v.strip().lower()


class VerifyBody(EmailBody):
    code: str = Field(..., max_length=20)


def _hash_code(email: str, token: str, code: str) -> str:
    return hmac.new(get_settings().JWT_SECRET.encode(), f"signup:{email}:{token}:{code}".encode(), hashlib.sha256).hexdigest()


def _ip(request: Request) -> str:
    return request.client.host if request.client else ""


def _allow_code(request: Request, email: str) -> None:
    if not mail_ready():
        raise HTTPException(status_code=503, detail="Registration is not open yet. Please contact MadTech.")
    if not (codes_per_ip.hit(_ip(request)) and codes_per_email.hit(email)):
        raise HTTPException(status_code=429, detail="Too many codes requested. Try again in an hour.")
    if not codes_per_day.hit("all"):
        raise HTTPException(status_code=429, detail="Registration is very busy today. Please contact MadTech.")


@router.get("")
async def register_info():
    """Is registration open, and what does a new studio start with?"""
    return {"success": True, "data": {"open": mail_ready(), "trial_storage": plan_size(trial_mb())}}


@router.post("")
async def register(body: RegisterBody, request: Request, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    _allow_code(request, body.email)
    # Hash first, so known and unknown emails take the same time
    password_hash = await asyncio.to_thread(hash_password, body.password)
    token = secrets.token_urlsafe(24)
    done = {"success": True, "data": {"email": body.email, "token": token, "minutes": CODE_MINUTES, "resend_seconds": RESEND_SECONDS}}

    if (await db.execute(select(StudioUser.user_id).where(func.lower(StudioUser.email) == body.email))).first():
        tasks.add_task(send_already_registered, body.email, str(request.base_url).rstrip("/"))
        return done

    now = datetime.now(timezone.utc)
    await db.execute(delete(PendingSignup).where(PendingSignup.expires_at < now - timedelta(days=1)))
    code = f"{secrets.randbelow(1_000_000):06d}"
    await db.merge(PendingSignup(
        email=body.email, studio_name=body.studio_name, name=body.name, password_hash=password_hash,
        code_hash=_hash_code(body.email, token, code), attempts=0, sent_at=now,
        expires_at=now + timedelta(minutes=CODE_MINUTES)))
    await db.commit()
    tasks.add_task(send_signup_code, body.email, body.studio_name, code, CODE_MINUTES)
    return done


@router.post("/resend")
async def resend(body: EmailBody, request: Request, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    _allow_code(request, body.email)
    now = datetime.now(timezone.utc)
    pending = await db.get(PendingSignup, body.email, with_for_update=True)
    if pending and (now - pending.sent_at).total_seconds() >= RESEND_SECONDS - 5:
        code = f"{secrets.randbelow(1_000_000):06d}"
        pending.code_hash = _hash_code(body.email, body.token, code)
        pending.attempts = 0
        pending.sent_at = now
        pending.expires_at = now + timedelta(minutes=CODE_MINUTES)
        tasks.add_task(send_signup_code, body.email, pending.studio_name, code, CODE_MINUTES)
    await db.commit()
    return {"success": True}


async def _free_slug(db: AsyncSession, studio_name: str) -> str:
    """Link name from the studio name: "Rosewood Weddings" -> rosewood-weddings."""
    plain = unicodedata.normalize("NFKD", studio_name).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:32].strip("-")
    if len(base) < 3:
        base = f"studio-{base}".strip("-")
    for n in range(1, 50):
        slug = base if n == 1 else f"{base}-{n}"
        if valid_slug(slug) and not (await db.execute(select(Studio.studio_id).where(Studio.slug == slug))).first():
            return slug
    return f"{base[:24]}-{secrets.token_hex(3)}"


@router.post("/verify")
async def verify(body: VerifyBody, request: Request, response: Response, tasks: BackgroundTasks,
                 db: AsyncSession = Depends(get_db)):
    if not tries_per_ip.hit(_ip(request)):
        raise HTTPException(status_code=429, detail="Too many tries. Try again in an hour.")
    code = re.sub(r"\D", "", body.code)
    # Locked, so many guesses at once still count one by one
    pending: Optional[PendingSignup] = await db.get(PendingSignup, body.email, with_for_update=True)
    now = datetime.now(timezone.utc)
    if not pending or pending.expires_at < now or pending.attempts >= MAX_ATTEMPTS:
        raise HTTPException(status_code=400, detail=WRONG)
    if not hmac.compare_digest(pending.code_hash, _hash_code(body.email, body.token, code)):
        pending.attempts += 1
        await db.commit()
        raise HTTPException(status_code=400, detail=WRONG)

    studio = Studio(slug=await _free_slug(db, pending.studio_name), name=pending.studio_name, theme=dict(DEFAULT_THEME),
                    contact={"email": pending.email}, storage_limit_mb=trial_mb(), status="active",
                    notes=f"Free trial, registered on the website {now:%d %b %Y}")
    db.add(studio)
    try:
        await db.flush()
        user = StudioUser(studio_id=studio.studio_id, email=pending.email, name=pending.name,
                          password_hash=pending.password_hash, role="studio", session_version=1, last_login_at=now)
        db.add(user)
        await db.delete(pending)
        await db.commit()
    except IntegrityError:
        # The same email or link name was taken a moment ago
        await db.rollback()
        raise HTTPException(status_code=409, detail="Something changed while you registered. Please try again.")
    set_session_cookie(response, request, user)
    tasks.add_task(tell_owner_new_studio, studio.name, studio.slug, user.name or "", user.email)
    return {"success": True, "data": {"redirect": home_for(user), "studio": studio.branding()}}
