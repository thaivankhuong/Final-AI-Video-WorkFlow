from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.dependencies import get_db_session
from backend.summary_reviews.schemas import SummaryReviewCreate, SummaryReviewQueueItemRead, SummaryReviewRead
from backend.summary_reviews.service import SummaryReviewArticleNotFoundError, SummaryReviewService

router = APIRouter(tags=["summary-reviews"])


def _to_review_read_model(review) -> SummaryReviewRead:
    return SummaryReviewRead(
        id=review.id,
        article_id=review.article_id,
        status=review.status,
        notes=review.notes,
        created_at=review.created_at,
    )


@router.get("/summary-reviews/queue", response_model=list[SummaryReviewQueueItemRead])
def list_summary_review_queue(session: Session = Depends(get_db_session)) -> list[SummaryReviewQueueItemRead]:
    queue = SummaryReviewService(session).list_review_queue()
    return [
        SummaryReviewQueueItemRead(
            article_id=article.id,
            title=article.title,
            source_name=article.source_name,
            published_at=article.published_at,
            summary=article.summary,
            score=article.score,
            review_status=review.status if review is not None else "pending",
            latest_review_notes=review.notes if review is not None else None,
        )
        for article, review in queue
    ]


@router.post("/articles/{article_id}/summary-review", response_model=SummaryReviewRead, status_code=status.HTTP_201_CREATED)
def create_summary_review(
    article_id: str,
    payload: SummaryReviewCreate,
    session: Session = Depends(get_db_session),
) -> SummaryReviewRead:
    try:
        review = SummaryReviewService(session).create_review(article_id, payload)
    except SummaryReviewArticleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found") from exc
    return _to_review_read_model(review)
