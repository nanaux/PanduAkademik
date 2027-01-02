"""favorit info, langganan topik, status notifikasi

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-04 20:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('saved_events',
                    sa.Column('id', sa.Integer(), primary_key=True),
                    sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
                    sa.Column('event_id', sa.Integer(), sa.ForeignKey('events.id', ondelete='CASCADE'), nullable=False),
                    sa.Column('remind', sa.Boolean(), nullable=False, server_default=sa.true()),
                    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
                    sa.UniqueConstraint('user_id', 'event_id', name='uq_saved_user_event'))
    op.create_index('ix_saved_events_user_id', 'saved_events', ['user_id'])
    op.create_index('ix_saved_events_event_id', 'saved_events', ['event_id'])
    op.create_table('topic_subscriptions',
                    sa.Column('id', sa.Integer(), primary_key=True),
                    sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
                    sa.Column('topic', sa.String(length=20), nullable=False),
                    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
                    sa.UniqueConstraint('user_id', 'topic', name='uq_sub_user_topic'))
    op.create_index('ix_topic_subscriptions_user_id', 'topic_subscriptions', ['user_id'])
    op.create_table('notification_state',
                    sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
                    sa.Column('seen_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_table('notification_state')
    op.drop_index('ix_topic_subscriptions_user_id', table_name='topic_subscriptions')
    op.drop_table('topic_subscriptions')
    op.drop_index('ix_saved_events_event_id', table_name='saved_events')
    op.drop_index('ix_saved_events_user_id', table_name='saved_events')
    op.drop_table('saved_events')
