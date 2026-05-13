from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.database import Base, create_engine_from_settings
from backend.app.main import create_app
from backend.app.settings import Settings


def _build_client(tmp_path: Path) -> TestClient:
    database_path = tmp_path / "sources.sqlite3"
    settings = Settings(database_url=f"sqlite:///{database_path}")
    engine = create_engine_from_settings(settings)
    Base.metadata.create_all(engine)
    return TestClient(create_app(settings))


def test_create_and_list_sources(tmp_path: Path) -> None:
    client = _build_client(tmp_path)

    create_response = client.post(
        "/api/v1/sources",
        json={
            "name": "VietnamNet AI",
            "source_type": "rss",
            "base_url": "https://vietnamnet.vn/ai.rss",
            "config": {"language": "vi", "category": "ai"},
        },
    )

    assert create_response.status_code == 201
    created = create_response.json()
    assert created["name"] == "VietnamNet AI"
    assert created["source_type"] == "rss"
    assert created["is_enabled"] is True

    list_response = client.get("/api/v1/sources")

    assert list_response.status_code == 200
    assert list_response.json() == [created]


def test_update_and_disable_source(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    created = client.post(
        "/api/v1/sources",
        json={
            "name": "GenK AI",
            "source_type": "rss",
            "base_url": "https://genk.vn/ai.rss",
            "config": {"language": "vi"},
        },
    ).json()

    update_response = client.patch(
        f"/api/v1/sources/{created['id']}",
        json={
            "name": "GenK AI Updated",
            "config": {"language": "vi", "region": "vn"},
        },
    )

    assert update_response.status_code == 200
    updated = update_response.json()
    assert updated["name"] == "GenK AI Updated"
    assert updated["config"] == {"language": "vi", "region": "vn"}
    assert updated["is_enabled"] is True

    disable_response = client.post(f"/api/v1/sources/{created['id']}/disable")

    assert disable_response.status_code == 200
    assert disable_response.json()["is_enabled"] is False


def test_duplicate_source_name_is_rejected(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    payload = {
        "name": "Duplicate Feed",
        "source_type": "rss",
        "base_url": "https://example.com/feed.rss",
        "config": {"language": "vi"},
    }

    first = client.post("/api/v1/sources", json=payload)
    second = client.post("/api/v1/sources", json=payload)

    assert first.status_code == 201
    assert second.status_code == 409
    assert second.json()["detail"] == "Source name already exists"
