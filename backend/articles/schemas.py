from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class ArticleRead(BaseModel):
    id: str
    crawl_run_id: str
    source_id: str | None
    url: str
    title: str
    source_name: str
    published_at: str | None
    summary: str | None
    content: str | None
    score: int | None
    latest_review_status: str
    latest_review_notes: str | None
    created_at: datetime
    updated_at: datetime
