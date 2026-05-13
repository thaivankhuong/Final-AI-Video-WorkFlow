import json
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.main import create_app
from backend.app.settings import Settings


class FakeCrawlRunner:
    def __init__(self, project_root: Path) -> None:
        self.project_root = project_root

    def run(self, *, run_date: str) -> dict:
        day_dir = self.project_root / "content" / "scripts" / "daily-ai-news" / run_date
        day_dir.mkdir(parents=True, exist_ok=True)
        run_stem = "001__101010__theverge__sample-story"
        latest = {
            "runStem": run_stem,
            "selectedAt": f"{run_date}T10:10:10+07:00",
            "files": {
                "selectedArticle": f"{run_stem}__selected-article.json",
                "rawNews": f"{run_stem}__raw-news.json",
                "segments": f"{run_stem}__segments.json",
                "script": f"{run_stem}__script.md",
            },
        }
        raw_articles = [
            {
                "title": "OpenAI raises a new infrastructure fund",
                "url": "https://example.com/openai-fund",
                "source": "The Verge",
                "publishedAt": "2026-05-11T08:00:00+00:00",
                "summary": "OpenAI is building out more infrastructure capital.",
                "content": "Detailed article body",
                "score": 92,
            },
            {
                "title": "AMD data center revenue jumps",
                "url": "https://example.com/amd-data-center",
                "source": "The Verge",
                "publishedAt": "2026-05-11T07:00:00+00:00",
                "summary": "AMD reports strong data center growth.",
                "content": "AMD article body",
                "score": 88,
            },
        ]
        selected_article = raw_articles[0]

        (day_dir / "latest-run.json").write_text(json.dumps(latest), encoding="utf-8")
        (day_dir / latest["files"]["rawNews"]).write_text(json.dumps(raw_articles), encoding="utf-8")
        (day_dir / latest["files"]["selectedArticle"]).write_text(json.dumps(selected_article), encoding="utf-8")
        (day_dir / latest["files"]["segments"]).write_text(json.dumps({"segments": []}), encoding="utf-8")
        (day_dir / latest["files"]["script"]).write_text("# script", encoding="utf-8")
        (day_dir / "crawl.log").write_text(
            "\n".join(
                [
                    "[info] Crawl started",
                    "[info] Selected top article bundle",
                    "[info] Crawl completed",
                ]
            ),
            encoding="utf-8",
        )

        return {"runStem": run_stem, "latestRunPath": str(day_dir / "latest-run.json")}


def _build_client(tmp_path: Path) -> TestClient:
    database_path = tmp_path / "platform.sqlite3"
    settings = Settings(database_url=f"sqlite:///{database_path}")
    project_root = tmp_path / "project"
    project_root.mkdir(parents=True, exist_ok=True)
    app = create_app(settings)
    app.state.settings = settings
    app.state.project_root = project_root
    app.state.crawl_runner = FakeCrawlRunner(project_root)

    return TestClient(app)


def _migrate_database(client: TestClient) -> None:
    engine = create_engine(client.app.state.settings.database_url, connect_args={"check_same_thread": False})
    with open("alembic/versions/20260511_0001_create_sources.py", "r", encoding="utf-8"):
        pass
    from alembic.command import upgrade
    from alembic.config import Config

    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.set_main_option("sqlalchemy.url", client.app.state.settings.database_url)
    upgrade(config, "head")
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    client.app.state.engine = engine
    client.app.state.session_factory = Session


def test_trigger_crawl_run_persists_run_and_imports_articles(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    source = client.post(
        "/api/v1/sources",
        json={
            "name": "The Verge AI",
            "source_type": "rss",
            "base_url": "https://example.com/feed.rss",
            "config": {"language": "en"},
        },
    ).json()

    response = client.post(
        "/api/v1/crawl-runs",
        json={"source_id": source["id"], "run_date": "2026-05-11"},
    )

    assert response.status_code == 201
    payload = response.json()
    assert payload["status"] == "completed"
    assert payload["imported_article_count"] == 2
    assert payload["source_id"] == source["id"]

    crawl_runs = client.get("/api/v1/crawl-runs")
    assert crawl_runs.status_code == 200
    assert len(crawl_runs.json()) == 1

    articles = client.get("/api/v1/articles")
    assert articles.status_code == 200
    assert len(articles.json()) == 2
    assert articles.json()[0]["crawl_run_id"] == payload["id"]


def test_repeated_crawl_updates_article_without_duplication(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    source = client.post(
        "/api/v1/sources",
        json={
            "name": "The Verge AI",
            "source_type": "rss",
            "base_url": "https://example.com/feed.rss",
            "config": {"language": "en"},
        },
    ).json()

    first = client.post("/api/v1/crawl-runs", json={"source_id": source["id"], "run_date": "2026-05-11"})
    second = client.post("/api/v1/crawl-runs", json={"source_id": source["id"], "run_date": "2026-05-12"})

    assert first.status_code == 201
    assert second.status_code == 201

    articles = client.get("/api/v1/articles")
    assert articles.status_code == 200
    assert len(articles.json()) == 2


def test_get_article_detail_exposes_lineage(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    source = client.post(
        "/api/v1/sources",
        json={
            "name": "The Verge AI",
            "source_type": "rss",
            "base_url": "https://example.com/feed.rss",
            "config": {"language": "en"},
        },
    ).json()

    crawl_run = client.post("/api/v1/crawl-runs", json={"source_id": source["id"], "run_date": "2026-05-11"}).json()
    article = client.get("/api/v1/articles").json()[0]

    detail = client.get(f"/api/v1/articles/{article['id']}")

    assert detail.status_code == 200
    payload = detail.json()
    assert payload["crawl_run_id"] == crawl_run["id"]
    assert payload["url"] == "https://example.com/openai-fund"
    assert payload["source_name"] == "The Verge"


def test_get_crawl_run_detail_exposes_operator_visibility(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    source = client.post(
        "/api/v1/sources",
        json={
            "name": "The Verge AI",
            "source_type": "rss",
            "base_url": "https://example.com/feed.rss",
            "config": {"language": "en"},
        },
    ).json()

    crawl_run = client.post("/api/v1/crawl-runs", json={"source_id": source["id"], "run_date": "2026-05-11"}).json()

    detail = client.get(f"/api/v1/crawl-runs/{crawl_run['id']}")

    assert detail.status_code == 200
    payload = detail.json()
    assert payload["id"] == crawl_run["id"]
    assert payload["source_name"] == "The Verge AI"
    assert payload["selected_at"] == "2026-05-11T10:10:10+07:00"
    assert payload["artifacts"]["rawNews"].endswith("__raw-news.json")
    assert payload["artifacts"]["script"].endswith("__script.md")
    assert len(payload["logs"]) == 1
    assert payload["logs"][0]["name"] == "crawl.log"
    assert payload["logs"][0]["path"].endswith("crawl.log")
    assert payload["logs"][0]["preview"] == [
        "[info] Crawl started",
        "[info] Selected top article bundle",
        "[info] Crawl completed",
    ]
    assert len(payload["imported_articles"]) == 2
    assert payload["imported_articles"][0]["url"] == "https://example.com/openai-fund"
    assert payload["imported_articles"][0]["title"] == "OpenAI raises a new infrastructure fund"


def test_get_crawl_run_detail_returns_not_found_for_unknown_run(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    detail = client.get("/api/v1/crawl-runs/missing-run")

    assert detail.status_code == 404
    assert detail.json()["detail"] == "Crawl run not found"
