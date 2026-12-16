"""
First-start accounts, from environment variables (never from code or git).

PLATFORM_OWNER_EMAIL / PLATFORM_OWNER_PASSWORD
    Creates the MadTech owner login if none exists yet.
STUDIO_ADMIN_EMAIL (default connect@shootatsightweddings.com) / ADMIN_PASSWORD
    Gives Shoot @ Sight (studio #1, created by migration 008) its login, so the
    studio keeps signing in with the password it already had.
Both are ignored once the login exists; change passwords in the app instead.
"""

import logging
import os

from sqlalchemy import func, select

from app.database import async_session_maker
from app.models.studio import Studio, StudioUser
from app.services.auth import hash_password

logger = logging.getLogger(__name__)


async def ensure_initial_accounts() -> None:
    async with async_session_maker() as db:
        owner_email = os.environ.get("PLATFORM_OWNER_EMAIL", "").strip().lower()
        owner_pw = os.environ.get("PLATFORM_OWNER_PASSWORD", "")
        has_owner = (await db.execute(select(StudioUser).where(StudioUser.role == "owner"))).first()
        if not has_owner and owner_email and owner_pw:
            db.add(StudioUser(studio_id=None, email=owner_email, name="MadTech",
                              password_hash=hash_password(owner_pw), role="owner"))
            logger.info("Created the Mad Album owner login")

        studio = (await db.execute(select(Studio).where(Studio.slug == "shootatsight"))).scalar_one_or_none()
        legacy_pw = os.environ.get("ADMIN_PASSWORD") or ""
        if studio and legacy_pw:
            has_login = (await db.execute(
                select(func.count()).select_from(StudioUser).where(StudioUser.studio_id == studio.studio_id)
            )).scalar()
            if not has_login:
                email = os.environ.get("STUDIO_ADMIN_EMAIL", "connect@shootatsightweddings.com").strip().lower()
                db.add(StudioUser(studio_id=studio.studio_id, email=email, name="Shoot @ Sight",
                                  password_hash=hash_password(legacy_pw), role="studio"))
                logger.info("Created the Shoot @ Sight studio login")
        await db.commit()
