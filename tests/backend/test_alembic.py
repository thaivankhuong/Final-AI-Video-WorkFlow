from pathlib import Path

from alembic.command import upgrade
from alembic.config import Config
from sqlalchemy import create_engine, inspect


def test_alembic_upgrade_creates_sources_table(tmp_path: Path) -> None:
    database_path = tmp_path / "alembic.sqlite3"
    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_path}")

    upgrade(config, "head")

    engine = create_engine(f"sqlite:///{database_path}")
    inspector = inspect(engine)
    columns = {column["name"] for column in inspector.get_columns("sources")}

    assert "sources" in inspector.get_table_names()
    assert {"id", "name", "source_type", "base_url", "config_json", "is_enabled"} <= columns


def test_alembic_upgrade_creates_crawl_runs_and_articles_tables(tmp_path: Path) -> None:
    database_path = tmp_path / "alembic-extra.sqlite3"
    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_path}")

    upgrade(config, "head")

    engine = create_engine(f"sqlite:///{database_path}")
    inspector = inspect(engine)

    crawl_run_columns = {column["name"] for column in inspector.get_columns("crawl_runs")}
    article_columns = {column["name"] for column in inspector.get_columns("articles")}

    assert "crawl_runs" in inspector.get_table_names()
    assert "articles" in inspector.get_table_names()
    assert {"id", "source_id", "status", "run_date", "imported_article_count"} <= crawl_run_columns
    assert {"id", "crawl_run_id", "source_id", "url", "title", "summary", "content"} <= article_columns


def test_alembic_upgrade_creates_summary_reviews_table(tmp_path: Path) -> None:
    database_path = tmp_path / "alembic-summary-reviews.sqlite3"
    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_path}")

    upgrade(config, "head")

    engine = create_engine(f"sqlite:///{database_path}")
    inspector = inspect(engine)
    review_columns = {column["name"] for column in inspector.get_columns("summary_reviews")}

    assert "summary_reviews" in inspector.get_table_names()
    assert {"id", "article_id", "status", "notes", "created_at"} <= review_columns
