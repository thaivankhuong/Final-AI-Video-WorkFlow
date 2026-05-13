"""add summary reviews

Revision ID: 20260512_0003
Revises: 20260511_0002
Create Date: 2026-05-12 08:30:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20260512_0003"
down_revision = "20260511_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "summary_reviews",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("article_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["article_id"], ["articles.id"], name=op.f("fk_summary_reviews_article_id_articles")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_summary_reviews")),
    )
    op.create_index(op.f("ix_summary_reviews_article_id"), "summary_reviews", ["article_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_summary_reviews_article_id"), table_name="summary_reviews")
    op.drop_table("summary_reviews")
