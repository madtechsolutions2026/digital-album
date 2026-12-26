"""Plans by storage, and studios that register themselves

Storage is now counted by the size of the photos a studio uploads, about 50
times the size of the copies kept, so existing allowances grow by the same
factor and nobody loses room. Photo limits on events and chapters are lifted.

Revision ID: 010
Revises: 009
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '010'
down_revision: Union[str, None] = '009'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column('events', 'photo_limit', server_default='0')
    op.execute("UPDATE events SET photo_limit = 0, chapter_limits = NULL")
    op.alter_column('studios', 'storage_limit_mb', server_default='102400')
    op.execute("UPDATE studios SET storage_limit_mb = LEAST(storage_limit_mb::bigint * 50, 10000000)")
    op.create_table(
        'pending_signups',
        sa.Column('email', sa.String(254), primary_key=True),
        sa.Column('studio_name', sa.String(120), nullable=False),
        sa.Column('name', sa.String(120), nullable=True),
        sa.Column('password_hash', sa.String(255), nullable=False),
        sa.Column('code_hash', sa.String(64), nullable=False),
        sa.Column('attempts', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('sent_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('pending_signups')
    op.execute("UPDATE studios SET storage_limit_mb = storage_limit_mb / 50")
    op.alter_column('studios', 'storage_limit_mb', server_default='5120')
    op.execute("UPDATE events SET photo_limit = 5000")
    op.alter_column('events', 'photo_limit', server_default='5000')
