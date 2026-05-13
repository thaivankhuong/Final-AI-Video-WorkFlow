from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.dependencies import get_db_session
from backend.crawls.schemas import CrawlRunCreate, CrawlRunDetailRead, CrawlRunImportedArticleRead, CrawlRunLogRead, CrawlRunRead
from backend.crawls.service import CrawlService

router = APIRouter(tags=["crawl-runs"])


def _to_read_model(crawl_run) -> CrawlRunRead:
    return CrawlRunRead(
        id=crawl_run.id,
        source_id=crawl_run.source_id,
        status=crawl_run.status,
        run_date=crawl_run.run_date,
        engine_name=crawl_run.engine_name,
        latest_run_path=crawl_run.latest_run_path,
        error_message=crawl_run.error_message,
        imported_article_count=crawl_run.imported_article_count,
        started_at=crawl_run.started_at,
        finished_at=crawl_run.finished_at,
    )


def _to_imported_article_model(article) -> CrawlRunImportedArticleRead:
    return CrawlRunImportedArticleRead(
        id=article.id,
        url=article.url,
        title=article.title,
        source_name=article.source_name,
        published_at=article.published_at,
        score=article.score,
    )


def _to_log_read_model(log: dict[str, str | list[str]]) -> CrawlRunLogRead:
    return CrawlRunLogRead(
        name=str(log["name"]),
        path=str(log["path"]),
        preview=[str(line) for line in log["preview"]],
    )


@router.get("/crawl-runs", response_model=list[CrawlRunRead])
def list_crawl_runs(request: Request, session: Session = Depends(get_db_session)) -> list[CrawlRunRead]:
    service = CrawlService(session, request.app.state.project_root, request.app.state.crawl_runner)
    return [_to_read_model(crawl_run) for crawl_run in service.list_runs()]


@router.get("/crawl-runs/{crawl_run_id}", response_model=CrawlRunDetailRead)
def get_crawl_run(crawl_run_id: str, request: Request, session: Session = Depends(get_db_session)) -> CrawlRunDetailRead:
    service = CrawlService(session, request.app.state.project_root, request.app.state.crawl_runner)
    try:
        crawl_run = service.get_run(crawl_run_id)
        source = service.get_run_source(crawl_run.source_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    selected_at, artifacts = service.load_run_artifacts(crawl_run)
    logs = service.list_run_logs(crawl_run)
    imported_articles = service.list_run_articles(crawl_run.id)

    return CrawlRunDetailRead(
        **_to_read_model(crawl_run).model_dump(),
        source_name=source.name,
        selected_at=selected_at,
        artifacts=artifacts,
        logs=[_to_log_read_model(log) for log in logs],
        imported_articles=[_to_imported_article_model(article) for article in imported_articles],
    )


@router.post("/crawl-runs", response_model=CrawlRunRead, status_code=status.HTTP_201_CREATED)
def create_crawl_run(
    payload: CrawlRunCreate,
    request: Request,
    session: Session = Depends(get_db_session),
) -> CrawlRunRead:
    service = CrawlService(session, request.app.state.project_root, request.app.state.crawl_runner)
    try:
        return _to_read_model(service.trigger_run(payload))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc
