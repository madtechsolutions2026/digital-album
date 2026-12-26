"""
Event model for wedding/celebration events.

Events represent individual weddings or celebrations that have associated photos.
Each event can have multiple photos uploaded to it.
"""

from datetime import datetime
from typing import TYPE_CHECKING

from typing import Optional

from sqlalchemy import Integer, String, DateTime, JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.photo import Photo


class Event(Base):
    """
    Event model representing a wedding or celebration.
    
    Attributes:
        event_id: Primary key, auto-incrementing integer
        name: Event name (e.g., "Smith Wedding 2024")
        event_date: Date of the event
        created_at: Timestamp when record was created
        updated_at: Timestamp when record was last updated
        photos: Relationship to associated Photo records
    """
    
    __tablename__ = "events"
    
    # Primary key
    event_id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
        index=True,
    )
    
    # Owning studio (Mad Album is multi-studio). Every studio route filters
    # on this; a studio can never see another studio's events.
    studio_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("studios.studio_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Event details
    name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Name of the event (e.g., 'Smith Wedding 2024')",
    )
    
    event_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        comment="Date and time of the event",
    )

    # Private access credentials - guests unlock the gallery with these
    # instead of creating an account. access_code is shown to guests
    # directly; password_hash is bcrypt, the plaintext password is only
    # ever returned once, at creation time.
    access_code: Mapped[str] = mapped_column(
        String(12),
        nullable=False,
        unique=True,
        index=True,
        comment="Unique code guests enter to access this event's gallery",
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Bcrypt hash of the access password (plaintext shown once at creation)",
    )

    # Shareable client link: /e/<share_slug> opens the album directly,
    # no code/password needed. Long and random, so it isn't guessable.
    share_slug: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        unique=True,
        index=True,
        comment="Random slug for the client share link",
    )

    venue: Mapped[Optional[str]] = mapped_column(
        String(255),
        nullable=True,
        comment="Venue / city shown on the album cover",
    )

    cover_url: Mapped[Optional[str]] = mapped_column(
        String(1024),
        nullable=True,
        comment="Photo URL used as the album cover (falls back to first photo)",
    )

    # Ordered list of chapter names (Haldi, Mehendi, Wedding...). Photos
    # carry their chapter in photo_metadata["category"]; this list only
    # controls order and lets empty chapters exist before uploads.
    categories: Mapped[Optional[list]] = mapped_column(
        JSON,
        nullable=True,
        comment="Ordered chapter names for this event",
    )

    # Photos this event may hold in all chapters together (0 = no limit)
    photo_limit: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=5000,
        server_default="5000",
        comment="Photos included with this event",
    )

    # The studio's own split, {main chapter: photos}. A chapter that isn't
    # listed shares what the event has left. See app/services/photo_quota.py.
    chapter_limits: Mapped[Optional[dict]] = mapped_column(
        JSON,
        nullable=True,
        comment="Optional photo limit per main chapter",
    )

    # Timestamps
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        comment="Timestamp when the record was created",
    )
    
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        comment="Timestamp when the record was last updated",
    )
    
    # Relationships
    photos: Mapped[list["Photo"]] = relationship(
        "Photo",
        back_populates="event",
        cascade="all, delete-orphan",
        # Never loaded implicitly: no code reads this collection, and loading
        # it pulls in every row below it (face vectors need pgvector).
        # Deletes still cascade via the database's ON DELETE CASCADE.
        lazy="noload",
        passive_deletes=True,
    )
    
    def __repr__(self) -> str:
        """String representation of Event."""
        return f"<Event(event_id={self.event_id}, name='{self.name}', event_date={self.event_date})>"
