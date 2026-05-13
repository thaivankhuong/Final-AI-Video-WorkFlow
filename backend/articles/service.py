from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.articles.models import Article
from backend.summary_reviews.models import SummaryReview


class ArticleNotFoundError(Exception):
    """Raised when an article is not found."""


class ArticleService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_articles(self) -> list[Article]:
        return list(
            self.session.scalars(
                select(Article).order_by(desc(Article.score), Article.created_at.asc(), Article.title.asc())
            )
        )

    def get_article(self, article_id: str) -> Article:
        article = self.session.get(Article, article_id)
        if article is None:
            raise ArticleNotFoundError(article_id)
        return article

    def get_latest_review(self, article_id: str) -> SummaryReview | None:
        return self.session.scalar(
            select(SummaryReview)
            .where(SummaryReview.article_id == article_id)
            .order_by(SummaryReview.created_at.desc())
            .limit(1)
        )
