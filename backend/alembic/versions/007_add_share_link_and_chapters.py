"""add client share link, venue, cover and chapter list to events

Revision ID: 007
Revises: 006
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '007'
down_revision: Union[str, None] = '006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    from app.services.auth import generate_share_slug

    op.add_column('events', sa.Column('share_slug', sa.String(length=32), nullable=True))
    op.add_column('events', sa.Column('venue', sa.String(length=255), nullable=True))
    op.add_column('events', sa.Column('cover_url', sa.String(length=1024), nullable=True))
    op.add_column('events', sa.Column('categories', sa.JSON(), nullable=True))

    # Every existing event gets a link straight away
    connection = op.get_bind()
    for (event_id,) in connection.execute(sa.text("SELECT event_id FROM events")).all():
        connection.execute(
            sa.text("UPDATE events SET share_slug = :slug WHERE event_id = :id"),
            {"slug": generate_share_slug(), "id": event_id},
        )

    op.alter_column('events', 'share_slug', nullable=False)
    op.create_index('ix_events_share_slug', 'events', ['share_slug'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_events_share_slug', table_name='events')
    op.drop_column('events', 'categories')
    op.drop_column('events', 'cover_url')
    op.drop_column('events', 'venue')
    op.drop_column('events', 'share_slug')
