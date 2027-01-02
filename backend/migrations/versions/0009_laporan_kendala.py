"""laporan kendala pengguna (hubungi admin)

Revision ID: 0009
Revises: 0008
Create Date: 2026-11-05 12:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('support_tickets',
                    sa.Column('id', sa.Integer(), primary_key=True),
                    sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
                    sa.Column('category', sa.String(20), nullable=False, server_default='lainnya'),
                    sa.Column('message', sa.Text(), nullable=False),
                    sa.Column('contact', sa.String(200), nullable=True),
                    sa.Column('context', sa.JSON(), nullable=True),
                    sa.Column('status', sa.String(12), nullable=False, server_default='baru'),
                    sa.Column('reply', sa.Text(), nullable=True),
                    sa.Column('replied_at', sa.DateTime(timezone=True), nullable=True),
                    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
                    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False))
    op.create_index('ix_support_tickets_user_id', 'support_tickets', ['user_id'])
    op.create_index('ix_support_tickets_status', 'support_tickets', ['status'])
    op.create_index('ix_support_tickets_created_at', 'support_tickets', ['created_at'])


def downgrade() -> None:
    op.drop_table('support_tickets')
