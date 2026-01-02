"""merge heads

Revision ID: 742c649a670f
Revises: 7f7740962b07, aa4cab959f4c
Create Date: 2025-12-25 22:16:42.661967

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '742c649a670f'
down_revision: Union[str, Sequence[str], None] = ('7f7740962b07', 'aa4cab959f4c')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
