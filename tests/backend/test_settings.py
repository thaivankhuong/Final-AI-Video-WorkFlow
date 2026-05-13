from backend.app.settings import Settings


def test_settings_provide_postgres_default_and_api_prefix(monkeypatch) -> None:
    monkeypatch.delenv("APP_ENV", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    settings = Settings.from_env()

    assert settings.app_env == "development"
    assert settings.api_prefix == "/api/v1"
    assert settings.database_url == "postgresql://postgres:postgres@localhost:5432/ai_video_platform"
