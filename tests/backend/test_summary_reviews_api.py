from pathlib import Path

from fastapi.testclient import TestClient

from tests.backend.test_crawl_runs_api import _build_client, _migrate_database


def _create_source_and_articles(client: TestClient) -> list[dict]:
    source = client.post(
        "/api/v1/sources",
        json={
            "name": "The Verge AI",
            "source_type": "rss",
            "base_url": "https://example.com/feed.rss",
            "config": {"language": "en"},
        },
    ).json()
    crawl_run = client.post("/api/v1/crawl-runs", json={"source_id": source["id"], "run_date": "2026-05-11"})
    assert crawl_run.status_code == 201
    articles = client.get("/api/v1/articles")
    assert articles.status_code == 200
    return articles.json()


def test_review_queue_lists_unreviewed_articles_in_priority_order(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    articles = _create_source_and_articles(client)

    response = client.get("/api/v1/summary-reviews/queue")

    assert response.status_code == 200
    payload = response.json()
    assert [item["article_id"] for item in payload] == [article["id"] for article in articles]
    assert [item["review_status"] for item in payload] == ["pending", "pending"]
    assert payload[0]["score"] == 92
    assert payload[1]["score"] == 88


def test_article_summary_can_be_approved_and_leaves_queue(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    articles = _create_source_and_articles(client)
    article = articles[0]

    response = client.post(
        f"/api/v1/articles/{article['id']}/summary-review",
        json={"status": "approved", "notes": "Looks accurate and concise."},
    )

    assert response.status_code == 201
    payload = response.json()
    assert payload["article_id"] == article["id"]
    assert payload["status"] == "approved"
    assert payload["notes"] == "Looks accurate and concise."

    queue = client.get("/api/v1/summary-reviews/queue")
    assert queue.status_code == 200
    assert [item["article_id"] for item in queue.json()] == [articles[1]["id"]]


def test_latest_review_status_is_returned_in_article_detail(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    article = _create_source_and_articles(client)[0]

    first_review = client.post(
        f"/api/v1/articles/{article['id']}/summary-review",
        json={"status": "needs_edit", "notes": "Too vague."},
    )
    assert first_review.status_code == 201

    second_review = client.post(
        f"/api/v1/articles/{article['id']}/summary-review",
        json={"status": "approved", "notes": "Rewritten summary is good."},
    )
    assert second_review.status_code == 201

    detail = client.get(f"/api/v1/articles/{article['id']}")

    assert detail.status_code == 200
    payload = detail.json()
    assert payload["latest_review_status"] == "approved"
    assert payload["latest_review_notes"] == "Rewritten summary is good."
