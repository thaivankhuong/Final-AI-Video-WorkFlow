from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.dependencies import get_db_session
from backend.articles.schemas import ArticleRead
from backend.articles.service import ArticleNotFoundError, ArticleService

router = APIRouter(tags=["articles"])


def _to_read_model(article, latest_review=None) -> ArticleRead:
    return ArticleRead(
        id=article.id,
        crawl_run_id=article.crawl_run_id,
        source_id=article.source_id,
        url=article.url,
        title=article.title,
        source_name=article.source_name,
        published_at=article.published_at,
        summary=article.summary,
        content=article.content,
        score=article.score,
        latest_review_status=latest_review.status if latest_review is not None else "pending",
        latest_review_notes=latest_review.notes if latest_review is not None else None,
        created_at=article.created_at,
        updated_at=article.updated_at,
    )


@router.get("/articles", response_model=list[ArticleRead])
def list_articles(session: Session = Depends(get_db_session)) -> list[ArticleRead]:
    return [_to_read_model(article) for article in ArticleService(session).list_articles()]


@router.get("/articles/{article_id}", response_model=ArticleRead)
def get_article(article_id: str, session: Session = Depends(get_db_session)) -> ArticleRead:
    service = ArticleService(session)
    try:
        article = service.get_article(article_id)
    except ArticleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found") from exc
    latest_review = service.get_latest_review(article_id)
    return _to_read_model(article, latest_review)
