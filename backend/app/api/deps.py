"""
Request context for Mad Album: who is signed in, and for which studio.

AccessMiddleware has already rejected anonymous requests to studio and
platform routes; these dependencies load the actual rows and give routes a
studio id to filter on. Every studio route MUST filter by ctx.studio_id.
"""

from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.event import Event
from app.models.studio import Studio, StudioUser
from app.services.sessions import COOKIE_NAME, Session, read_session_token


@dataclass
class StudioContext:
    user: StudioUser
    studio: Studio

    @property
    def studio_id(self) -> int:
        return self.studio.studio_id


async def _load_user(request: Request, db: AsyncSession) -> StudioUser:
    session: Session = read_session_token(request.cookies.get(COOKIE_NAME, ""))
    if not session:
        raise HTTPException(status_code=401, detail="Please sign in.")
    user = await db.get(StudioUser, session.user_id)
    if not user or not user.is_active or user.session_version != session.version or user.role != session.role:
        raise HTTPException(status_code=401, detail="Your session has ended. Please sign in again.")
    return user


async def current_user(request: Request, db: AsyncSession = Depends(get_db)) -> StudioUser:
    return await _load_user(request, db)


async def require_studio(request: Request, db: AsyncSession = Depends(get_db)) -> StudioContext:
    user = await _load_user(request, db)
    if user.role != "studio" or not user.studio_id:
        raise HTTPException(status_code=403, detail="This page is for studio accounts.")
    studio = await db.get(Studio, user.studio_id)
    if not studio:
        raise HTTPException(status_code=401, detail="Please sign in.")
    if studio.status != "active":
        raise HTTPException(status_code=403, detail="This studio account is paused. Please contact MadTech.")
    return StudioContext(user=user, studio=studio)


async def require_owner(request: Request, db: AsyncSession = Depends(get_db)) -> StudioUser:
    user = await _load_user(request, db)
    if user.role != "owner":
        raise HTTPException(status_code=403, detail="Only the Mad Album owner can do this.")
    return user


async def owned_event(db: AsyncSession, event_id: int, ctx: StudioContext) -> Event:
    """The event, if it belongs to this studio. Anything else looks like 'not found'."""
    from sqlalchemy.orm import noload
    from app.exceptions import EventNotFoundError

    event = (await db.execute(
        select(Event).options(noload(Event.photos))
        .where(Event.event_id == event_id, Event.studio_id == ctx.studio_id)
    )).scalar_one_or_none()
    if not event:
        raise EventNotFoundError(event_id)
    return event
