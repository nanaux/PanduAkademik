"""log aktivitas tetap ada saat akun admin dihapus

Revision ID: 0011
Revises: 0010
Create Date: 2026-11-17 10:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('admin_activity_logs', sa.Column('actor_name', sa.String(length=255), nullable=True))
    op.add_column('admin_activity_logs', sa.Column('actor_email', sa.String(length=255), nullable=True))
    # Salin nama/email pelaku untuk baris lama sebelum tautan ke akun bisa dilepas.
    op.execute(
        "UPDATE admin_activity_logs SET actor_name = (SELECT name FROM users WHERE users.id = admin_activity_logs.user_id), "
        "actor_email = (SELECT email FROM users WHERE users.id = admin_activity_logs.user_id)"
    )
    with op.batch_alter_table('admin_activity_logs') as batch:
        batch.alter_column('user_id', existing_type=sa.Integer(), nullable=True)
    bind = op.get_bind()
    if bind.dialect.name == 'postgresql':
        op.drop_constraint('admin_activity_logs_user_id_fkey', 'admin_activity_logs', type_='foreignkey')
        op.create_foreign_key('admin_activity_logs_user_id_fkey', 'admin_activity_logs', 'users',
                              ['user_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    op.drop_column('admin_activity_logs', 'actor_email')
    op.drop_column('admin_activity_logs', 'actor_name')
