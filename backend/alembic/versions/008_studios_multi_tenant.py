"""Mad Album: studios (tenants), studio logins, events owned by a studio

Every existing event becomes Shoot @ Sight's (studio #1), with the branding
that used to be hard-coded in frontend/src/config/studio.js. Logins are
created at app start-up from environment variables (see app/services/bootstrap.py),
never stored in a migration.

Revision ID: 008
Revises: 007
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '008'
down_revision: Union[str, None] = '007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

R2 = 'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev'

SHOOT_AT_SIGHT = {
    'slug': 'shootatsight',
    'name': 'Shoot @ Sight',
    'tagline': 'Wedding photographers & filmmakers',
    'logo_url': f'{R2}/common/logo_1.webp',
    'theme': {'ink': '#1e1813', 'accent': '#C6A15B', 'paper': '#fdf8f3'},
    'contact': {
        'whatsapp': '919900233338',
        'phone': '+91 99002 33338',
        'email': 'connect@shootatsightweddings.com',
        'instagram': 'shootatsightweddings',
        'website': 'https://www.shootatsightweddings.com',
        'contactPage': 'https://www.shootatsightweddings.com/contact',
    },
    'backdrops': {
        'landscape': [
            f'{R2}/NAVEEN%20AND%20KATE/SYD08467.webp',
            f'{R2}/common/_DSC3521_-_Copy.webp',
            f'{R2}/common/KRP_9777.webp',
            f'{R2}/common/2S9A3065.webp',
        ],
        'portrait': [
            f'{R2}/common/SAS_3280.webp',
            f'{R2}/common/NGD_4961.webp',
            f'{R2}/common/_I3A6612.webp',
        ],
    },
}


def upgrade() -> None:
    studios = op.create_table(
        'studios',
        sa.Column('studio_id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('slug', sa.String(length=40), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('tagline', sa.String(length=200), nullable=True),
        sa.Column('logo_url', sa.String(length=1024), nullable=True),
        sa.Column('theme', sa.JSON(), nullable=True),
        sa.Column('contact', sa.JSON(), nullable=True),
        sa.Column('backdrops', sa.JSON(), nullable=True),
        sa.Column('status', sa.String(length=16), nullable=False, server_default='active'),
        sa.Column('storage_limit_mb', sa.Integer(), nullable=False, server_default='5120'),
        sa.Column('notes', sa.String(length=1000), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index('ix_studios_slug', 'studios', ['slug'], unique=True)

    op.create_table(
        'studio_users',
        sa.Column('user_id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('studio_id', sa.Integer(), sa.ForeignKey('studios.studio_id', ondelete='CASCADE'), nullable=True),
        sa.Column('email', sa.String(length=254), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=True),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('role', sa.String(length=16), nullable=False, server_default='studio'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('session_version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('last_login_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index('ix_studio_users_email', 'studio_users', ['email'], unique=True)
    op.create_index('ix_studio_users_studio_id', 'studio_users', ['studio_id'])

    op.bulk_insert(studios, [SHOOT_AT_SIGHT])

    # Every existing event belongs to Shoot @ Sight
    op.add_column('events', sa.Column('studio_id', sa.Integer(), nullable=True))
    op.execute("UPDATE events SET studio_id = (SELECT studio_id FROM studios WHERE slug = 'shootatsight')")
    op.alter_column('events', 'studio_id', nullable=False)
    op.create_foreign_key('fk_events_studio', 'events', 'studios', ['studio_id'], ['studio_id'], ondelete='CASCADE')
    op.create_index('ix_events_studio_id', 'events', ['studio_id'])


def downgrade() -> None:
    op.drop_index('ix_events_studio_id', table_name='events')
    op.drop_constraint('fk_events_studio', 'events', type_='foreignkey')
    op.drop_column('events', 'studio_id')
    op.drop_index('ix_studio_users_studio_id', table_name='studio_users')
    op.drop_index('ix_studio_users_email', table_name='studio_users')
    op.drop_table('studio_users')
    op.drop_index('ix_studios_slug', table_name='studios')
    op.drop_table('studios')
