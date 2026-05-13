from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

ReviewStatus = Literal["pending", "approved", "rejected", "needs_edit"]
ReviewDecisionStatus = Literal["approved", "rejected", "needs_edit"]


class SummaryReviewCreate(BaseModel):
    status: ReviewDecisionStatus
    notes: str | None = None


class SummaryReviewRead(BaseModel):
    id: str
    article_id: str
    status: ReviewDecisionStatus
    notes: str | None
    created_at: datetime


class SummaryReviewQueueItemRead(BaseModel):
    article_id: str
    title: str
    source_name: str
    published_at: str | None
    summary: str | None
    score: int | None
    review_status: ReviewStatus
    latest_review_notes: str | None
