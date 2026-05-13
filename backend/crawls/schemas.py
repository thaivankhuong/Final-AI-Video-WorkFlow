from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel


class CrawlRunCreate(BaseModel):
    source_id: str
    run_date: date


class CrawlRunRead(BaseModel):
    id: str
    source_id: str
    status: str
    run_date: date
    engine_name: str
    latest_run_path: str | None
    error_message: str | None
    imported_article_count: int
    started_at: datetime
    finished_at: datetime | None


class CrawlRunImportedArticleRead(BaseModel):
    id: str
    url: str
    title: str
    source_name: str
    published_at: str | None
    score: int | None


class CrawlRunLogRead(BaseModel):
    name: str
    path: str
    preview: list[str]


class CrawlRunDetailRead(CrawlRunRead):
    source_name: str
    selected_at: str | None
    artifacts: dict[str, str]
    logs: list[CrawlRunLogRead]
    imported_articles: list[CrawlRunImportedArticleRead]
