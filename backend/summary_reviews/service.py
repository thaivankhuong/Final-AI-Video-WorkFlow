from __future__ import annotations

from collections.abc import Iterable

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.articles.models import Article
from backend.summary_reviews.models import SummaryReview
from backend.summary_reviews.schemas import SummaryReviewCreate


class SummaryReviewArticleNotFoundError(Exception):
    """Raised when a review target article does not exist."""


class SummaryReviewService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_review_queue(self) -> list[tuple[Article, SummaryReview | None]]:
        articles = list(
            self.session.scalars(
                select(Article).order_by(desc(Article.score), desc(Article.published_at), Article.created_at.asc())
            )
        )
        latest_reviews = self._latest_reviews_for(article.id for article in articles)
        queue: list[tuple[Article, SummaryReview | None]] = []
        for article in articles:
            latest_review = latest_reviews.get(article.id)
            if latest_review is None or latest_review.status == "needs_edit":
                queue.append((article, latest_review))
        return queue

    def create_review(self, article_id: str, payload: SummaryReviewCreate) -> SummaryReview:
        article = self.session.get(Article, article_id)
        if article is None:
            raise SummaryReviewArticleNotFoundError(article_id)
        review = SummaryReview(article_id=article_id, status=payload.status, notes=payload.notes)
        self.session.add(review)
        self.session.commit()
        self.session.refresh(review)
        return review

    def get_latest_review(self, article_id: str) -> SummaryReview | None:
        return self._latest_reviews_for([article_id]).get(article_id)

    def _latest_reviews_for(self, article_ids: Iterable[str]) -> dict[str, SummaryReview]:
        article_id_list = list(article_ids)
        if not article_id_list:
            return {}
        reviews = list(
            self.session.scalars(
                select(SummaryReview)
                .where(SummaryReview.article_id.in_(article_id_list))
                .order_by(SummaryReview.article_id.asc(), SummaryReview.created_at.desc())
            )
        )
        latest_reviews: dict[str, SummaryReview] = {}
        for review in reviews:
            latest_reviews.setdefault(review.article_id, review)
        return latest_reviews
