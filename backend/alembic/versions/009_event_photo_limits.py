"""Photo allowance per event, and the studio's own split between chapters

New events get 5,000 photos. Events that already hold more keep what they have
(their allowance becomes their current count), so nothing is cut off.

Revision ID: 009
Revises: 008
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '009'
down_revision: Union[str, None] = '008'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('events', sa.Column('photo_limit', sa.Integer(), nullable=False, server_default='5000'))
    op.add_column('events', sa.Column('chapter_limits', sa.JSON(), nullable=True))
    op.execute("""
        UPDATE events e SET photo_limit = c.n
        FROM (SELECT event_id, COUNT(*) AS n FROM photos GROUP BY event_id) c
        WHERE c.event_id = e.event_id AND c.n > 5000
    """)


def downgrade() -> None:
    op.drop_column('events', 'chapter_limits')
    op.drop_column('events', 'photo_limit')
