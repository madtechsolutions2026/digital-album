"""
Studios (tenants) and their logins - Mad Album is multi-studio.

Every event belongs to exactly one studio. A studio's branding (name, logo,
colours, contacts) themes its own client albums and studio console. The
Mad Album platform itself (login, owner panel) uses the MadTech theme.

Logins:
    role "studio"  - a photographer account; sees only its own studio's data
    role "owner"   - MadTech platform owner; manages studios, sees no photos
"""

from datetime import datetime
from typing import Optional

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Studio(Base):
    __tablename__ = "studios"

    studio_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # URL name: madalbum.../<slug>/<album>. Lowercase letters, digits, hyphens.
    slug: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    tagline: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    logo_url: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)

    # Theme: three colours drive every album and console screen
    # (see frontend src/config/studio.js applyStudio).
    theme: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    # Contact buttons on the album's closing section; empty hides a button
    contact: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    # Optional studio photos used as console backgrounds
    backdrops: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    # active | paused. Paused studios cannot sign in or upload; their client
    # albums stay viewable so couples are never cut off mid-dispute.
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")

    # Plan storage in megabytes (0 = no limit), counted by the size of the
    # photos the studio uploads (services/studio_usage.py)
    storage_limit_mb: Mapped[int] = mapped_column(Integer, nullable=False, default=102_400)

    # Free text for MadTech: plan, price, billing notes
    notes: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    def branding(self) -> dict:
        """Public branding - safe to send to anyone viewing an album."""
        return {
            "slug": self.slug,
            "name": self.name,
            "tagline": self.tagline or "",
            "logo": self.logo_url or "",
            "theme": self.theme or {},
            "contact": self.contact or {},
            "backdrops": self.backdrops or {},
        }


class StudioUser(Base):
    __tablename__ = "studio_users"

    user_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # NULL for the platform owner
    studio_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("studios.studio_id", ondelete="CASCADE"), nullable=True, index=True
    )

    email: Mapped[str] = mapped_column(String(254), nullable=False, unique=True, index=True)
    name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="studio")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    # Bumped on every password change; sessions carry it, so a change signs
    # every existing session out.
    session_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class PendingSignup(Base):
    """A studio that filled in the register form but has not entered the code
    from its email yet. Becomes a Studio + StudioUser once the code is right."""

    __tablename__ = "pending_signups"

    email: Mapped[str] = mapped_column(String(254), primary_key=True)
    studio_name: Mapped[str] = mapped_column(String(120), nullable=False)
    name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
