"""tahap, tingkat prestasi, dan program Info Kampus

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-05 10:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('events', sa.Column('stage', sa.String(20), nullable=True))
    op.add_column('events', sa.Column('level', sa.String(20), nullable=True))
    op.add_column('events', sa.Column('program', sa.String(200), nullable=True))
    op.create_index('ix_events_program', 'events', ['program'])


def downgrade() -> None:
    op.drop_index('ix_events_program', table_name='events')
    op.drop_column('events', 'program')
    op.drop_column('events', 'level')
    op.drop_column('events', 'stage')
