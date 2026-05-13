from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.articles.models import Article
from backend.crawls.models import CrawlRun
from backend.crawls.schemas import CrawlRunCreate
from backend.sources.models import Source


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class CrawlService:
    def __init__(self, session: Session, project_root: Path, runner) -> None:
        self.session = session
        self.project_root = project_root
        self.runner = runner

    def list_runs(self) -> list[CrawlRun]:
        return list(self.session.scalars(select(CrawlRun).order_by(CrawlRun.started_at.desc())))

    def get_run(self, crawl_run_id: str) -> CrawlRun:
        crawl_run = self.session.get(CrawlRun, crawl_run_id)
        if crawl_run is None:
            raise ValueError("Crawl run not found")
        return crawl_run

    def get_run_source(self, source_id: str) -> Source:
        source = self.session.get(Source, source_id)
        if source is None:
            raise ValueError("Source not found")
        return source

    def list_run_articles(self, crawl_run_id: str) -> list[Article]:
        return list(
            self.session.scalars(
                select(Article)
                .where(Article.crawl_run_id == crawl_run_id)
                .order_by(Article.score.desc(), Article.published_at.desc(), Article.created_at.asc())
            )
        )

    def load_run_artifacts(self, crawl_run: CrawlRun) -> tuple[str | None, dict[str, str]]:
        if not crawl_run.latest_run_path:
            return None, {}
        latest_run_path = Path(crawl_run.latest_run_path)
        latest = json.loads(latest_run_path.read_text(encoding="utf-8"))
        day_dir = latest_run_path.parent
        artifacts = {name: str(day_dir / relative_path) for name, relative_path in latest.get("files", {}).items()}
        return latest.get("selectedAt"), artifacts

    def list_run_logs(self, crawl_run: CrawlRun) -> list[dict[str, str | list[str]]]:
        if not crawl_run.latest_run_path:
            return []
        day_dir = Path(crawl_run.latest_run_path).parent
        logs: list[dict[str, str | list[str]]] = []
        for log_path in sorted(day_dir.glob("*.log")):
            preview = log_path.read_text(encoding="utf-8").splitlines()[:10]
            logs.append({"name": log_path.name, "path": str(log_path), "preview": preview})
        return logs

    def trigger_run(self, payload: CrawlRunCreate) -> CrawlRun:
        source = self.session.get(Source, payload.source_id)
        if source is None:
            raise ValueError("Source not found")

        crawl_run = CrawlRun(
            source_id=payload.source_id,
            status="running",
            run_date=payload.run_date,
            started_at=utc_now(),
        )
        self.session.add(crawl_run)
        self.session.commit()
        self.session.refresh(crawl_run)

        try:
            runner_result = self.runner.run(run_date=payload.run_date.isoformat())
            latest_run_path = Path(runner_result["latestRunPath"])
            imported_count = self._import_articles(
                crawl_run_id=crawl_run.id,
                source_id=source.id,
                latest_run_path=latest_run_path,
            )
            crawl_run.status = "completed"
            crawl_run.latest_run_path = str(latest_run_path)
            crawl_run.imported_article_count = imported_count
            crawl_run.finished_at = utc_now()
            self.session.commit()
            self.session.refresh(crawl_run)
            return crawl_run
        except Exception as exc:
            crawl_run.status = "failed"
            crawl_run.error_message = str(exc)
            crawl_run.finished_at = utc_now()
            self.session.commit()
            self.session.refresh(crawl_run)
            raise

    def _import_articles(self, *, crawl_run_id: str, source_id: str, latest_run_path: Path) -> int:
        latest = json.loads(latest_run_path.read_text(encoding="utf-8"))
        day_dir = latest_run_path.parent
        raw_news_path = day_dir / latest["files"]["rawNews"]
        raw_articles = json.loads(raw_news_path.read_text(encoding="utf-8"))
        count = 0
        for raw_article in raw_articles:
            url = raw_article["url"]
            article = self.session.scalar(select(Article).where(Article.url == url))
            if article is None:
                article = Article(
                    crawl_run_id=crawl_run_id,
                    source_id=source_id,
                    url=url,
                    title=raw_article.get("title", "Untitled"),
                    source_name=raw_article.get("source", ""),
                    published_at=raw_article.get("publishedAt"),
                    summary=raw_article.get("summary"),
                    content=raw_article.get("content"),
                    score=raw_article.get("score"),
                )
                self.session.add(article)
            else:
                article.crawl_run_id = crawl_run_id
                article.source_id = source_id
                article.title = raw_article.get("title", article.title)
                article.source_name = raw_article.get("source", article.source_name)
                article.published_at = raw_article.get("publishedAt")
                article.summary = raw_article.get("summary")
                article.content = raw_article.get("content")
                article.score = raw_article.get("score")
            count += 1
        self.session.commit()
        return count
