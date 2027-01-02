"""multi admin audit trail and created_by

Revision ID: 0010
Revises: 0009
Create Date: 2026-11-15 18:30:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0010'
down_revision = '0009'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Kolom created_by pada documents dan events
    op.add_column('documents', sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True))
    op.add_column('events', sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True))

    # 2. Tabel admin_activity_logs
    op.create_table(
        'admin_activity_logs',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('action', sa.String(length=50), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('entity_id', sa.String(length=100), nullable=True),
        sa.Column('details', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_admin_activity_logs_user_id', 'admin_activity_logs', ['user_id'])
    op.create_index('ix_admin_activity_logs_action', 'admin_activity_logs', ['action'])
    op.create_index('ix_admin_activity_logs_entity_type', 'admin_activity_logs', ['entity_type'])
    op.create_index('ix_admin_activity_logs_created_at', 'admin_activity_logs', ['created_at'])

    # 3. Update status 'Dicabut' -> 'Tidak Berlaku'
    op.execute("UPDATE documents SET status = 'Tidak Berlaku' WHERE status = 'Dicabut'")


def downgrade() -> None:
    op.execute("UPDATE documents SET status = 'Dicabut' WHERE status = 'Tidak Berlaku'")
    op.drop_table('admin_activity_logs')
    op.drop_column('events', 'created_by')
    op.drop_column('documents', 'created_by')

