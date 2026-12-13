"""add_transcript_source_type

Revision ID: 3bc608c0872e
Revises: a6267b2b7a96
Create Date: 2026-12-12 23:06:10.535338

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '3bc608c0872e'
down_revision: Union[str, None] = 'a6267b2b7a96'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('transcripts') as batch_op:
        batch_op.add_column(sa.Column('source_type', sa.String(length=32), nullable=False, server_default='video'))
        batch_op.alter_column('video_id',
                   existing_type=sa.VARCHAR(length=36),
                   nullable=True)


def downgrade() -> None:
    with op.batch_alter_table('transcripts') as batch_op:
        batch_op.alter_column('video_id',
                   existing_type=sa.VARCHAR(length=36),
                   nullable=False)
        batch_op.drop_column('source_type')
