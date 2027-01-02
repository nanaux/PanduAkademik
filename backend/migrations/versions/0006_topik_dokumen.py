"""topik dokumen (sama dengan Info Kampus)

Revision ID: 0006
Revises: 0005
Create Date: 2026-10-29 11:30:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('topic', sa.String(length=20), nullable=False, server_default='akademik'))
    op.create_index(op.f('ix_documents_topic'), 'documents', ['topic'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_documents_topic'), table_name='documents')
    op.drop_column('documents', 'topic')
