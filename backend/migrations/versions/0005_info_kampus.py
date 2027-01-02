"""info kampus (poster & berita: seminar, lomba, beasiswa, KKN, maba)

Revision ID: 0005
Revises: 0004
Create Date: 2026-10-29 10:40:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('events',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('title', sa.String(length=300), nullable=False),
    sa.Column('topic', sa.String(length=20), nullable=False),
    sa.Column('kind', sa.String(length=40), nullable=False),
    sa.Column('content', sa.Text(), nullable=True),
    sa.Column('summary', sa.Text(), nullable=True),
    sa.Column('summary_en', sa.Text(), nullable=True),
    sa.Column('summary_zh', sa.Text(), nullable=True),
    sa.Column('start_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('end_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('all_day', sa.Boolean(), nullable=False),
    sa.Column('location', sa.String(length=300), nullable=True),
    sa.Column('mode', sa.String(length=10), nullable=False),
    sa.Column('organizer', sa.String(length=300), nullable=True),
    sa.Column('registration_url', sa.String(length=500), nullable=True),
    sa.Column('fee', sa.String(length=120), nullable=True),
    sa.Column('source_url', sa.String(length=500), nullable=True),
    sa.Column('poster_path', sa.String(length=500), nullable=True),
    sa.Column('poster_sha256', sa.String(length=64), nullable=True),
    sa.Column('poster_type', sa.String(length=40), nullable=True),
    sa.Column('status', sa.Enum('draf', 'terbit', 'arsip', name='eventstatus', native_enum=False, length=32), nullable=False),
    sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('ai_status', sa.String(length=20), nullable=False),
    sa.Column('ai_note', sa.Text(), nullable=True),
    sa.Column('extracted', sa.JSON(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_events_start_at'), 'events', ['start_at'], unique=False)
    op.create_index(op.f('ix_events_status'), 'events', ['status'], unique=False)
    op.create_index(op.f('ix_events_poster_sha256'), 'events', ['poster_sha256'], unique=False)
    op.create_index(op.f('ix_events_topic'), 'events', ['topic'], unique=False)
    op.create_index(op.f('ix_events_published_at'), 'events', ['published_at'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_events_published_at'), table_name='events')
    op.drop_index(op.f('ix_events_topic'), table_name='events')
    op.drop_index(op.f('ix_events_poster_sha256'), table_name='events')
    op.drop_index(op.f('ix_events_status'), table_name='events')
    op.drop_index(op.f('ix_events_start_at'), table_name='events')
    op.drop_table('events')
