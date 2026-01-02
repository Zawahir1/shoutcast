"""add_seconds_used_to_minute_grants

Revision ID: 457675cdfde3
Revises: 9542295e4888
Create Date: 2025-12-08 04:00:09.655412

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '457675cdfde3'
down_revision: Union[str, Sequence[str], None] = '9542295e4888'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('minute_grants', sa.Column('seconds_used', sa.Integer(), nullable=False, server_default='0'))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('minute_grants', 'seconds_used')
