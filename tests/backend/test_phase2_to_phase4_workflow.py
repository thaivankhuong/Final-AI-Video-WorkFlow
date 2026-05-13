from pathlib import Path

from tests.backend.test_crawl_runs_api import _build_client, _migrate_database


def _prepare_approved_article(client) -> str:
    source = client.post(
        "/api/v1/sources",
        json={
            "name": "The Verge AI",
            "source_type": "rss",
            "base_url": "https://example.com/feed.rss",
            "config": {"language": "en"},
        },
    ).json()
    client.post("/api/v1/crawl-runs", json={"source_id": source["id"], "run_date": "2026-05-11"})
    article_id = client.get("/api/v1/articles").json()[0]["id"]
    review = client.post(
        f"/api/v1/articles/{article_id}/summary-review",
        json={"status": "approved", "notes": "Approved for preproduction"},
    )
    assert review.status_code == 201
    return article_id


def test_phase2_workflow_enforces_approved_summary_and_operator_ready(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    article_id = _prepare_approved_article(client)

    draft = client.post(
        "/api/v1/scripts/drafts",
        json={"article_id": article_id, "title": "Draft 1", "content": "Opening line"},
    )
    assert draft.status_code == 201
    draft_payload = draft.json()
    draft_id = draft_payload["id"]
    revision_id = draft_payload["revisions"][0]["id"]

    revision = client.post(f"/api/v1/scripts/drafts/{draft_id}/revisions", json={"content": "Updated line"})
    assert revision.status_code == 200

    tts = client.post(
        "/api/v1/tts/renders",
        json={"script_draft_id": draft_id, "script_revision_id": revision_id, "voice_profile": "vi-female"},
    )
    assert tts.status_code == 201
    assert tts.json()["status"] == "completed"

    image = client.post(
        "/api/v1/assets/images",
        json={"name": "Image A", "source": "unsplash", "preview_path": "assets/image-a.jpg", "tags": ["hero"]},
    ).json()
    music = client.post(
        "/api/v1/assets/music",
        json={"name": "Music A", "source": "mixkit", "preview_path": "assets/music-a.mp3", "tags": ["modern"]},
    ).json()
    client.patch(f"/api/v1/assets/{image['id']}/selection", json={"selected": True})
    client.patch(f"/api/v1/assets/{music['id']}/selection", json={"selected": True})

    operator = client.get(f"/api/v1/preproduction/operator-flow/{article_id}")
    assert operator.status_code == 200
    assert operator.json()["ready_for_scene_generation"] is True


def test_phase3_scene_library_flow_creates_accepted_scene(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    article_id = _prepare_approved_article(client)

    script = client.post(
        "/api/v1/scripts/drafts",
        json={"article_id": article_id, "title": "Scene Draft", "content": "Scene content"},
    ).json()
    scene = client.post(
        "/api/v1/scenes/drafts",
        json={
            "article_id": article_id,
            "script_draft_id": script["id"],
            "script_revision_id": script["revisions"][0]["id"],
            "image_asset_ids": [],
            "music_asset_id": None,
            "html": "<div>Scene</div>",
            "render_spec": {"component": "HookPage"},
        },
    )
    assert scene.status_code == 201
    draft = scene.json()
    revision_id = draft["revisions"][0]["id"]

    preview = client.post(
        f"/api/v1/scenes/drafts/{draft['id']}/previews",
        json={"revision_id": revision_id, "status": "completed", "artifact_path": "preview/scene-1.mp4"},
    )
    assert preview.status_code == 200
    assert preview.json()["status"] == "preview_ready"

    decision = client.post(
        f"/api/v1/scenes/drafts/{draft['id']}/decision",
        json={"revision_id": revision_id, "action": "approve"},
    )
    assert decision.status_code == 200
    assert decision.json()["status"] == "accepted"

    accepted = client.get("/api/v1/scenes/accepted")
    assert accepted.status_code == 200
    assert len(accepted.json()) == 1


def test_phase4_template_assembly_render_history_flow(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    article_id = _prepare_approved_article(client)

    script = client.post(
        "/api/v1/scripts/drafts",
        json={"article_id": article_id, "title": "Scene Draft", "content": "Scene content"},
    ).json()
    scene = client.post(
        "/api/v1/scenes/drafts",
        json={
            "article_id": article_id,
            "script_draft_id": script["id"],
            "script_revision_id": script["revisions"][0]["id"],
            "image_asset_ids": [],
            "music_asset_id": None,
            "html": "<div>Scene</div>",
            "render_spec": {"component": "HookPage"},
        },
    ).json()
    revision_id = scene["revisions"][0]["id"]
    client.post(
        f"/api/v1/scenes/drafts/{scene['id']}/decision",
        json={"revision_id": revision_id, "action": "approve"},
    )
    accepted_scene = client.get("/api/v1/scenes/accepted").json()[0]

    template = client.post(
        "/api/v1/templates",
        json={"name": "Daily Template", "slots": [{"slot_key": "hook", "scene_type": "hook"}]},
    )
    assert template.status_code == 201
    template_id = template.json()["id"]

    assembly = client.post(
        "/api/v1/video-assemblies",
        json={
            "template_id": template_id,
            "title": "Daily Video 01",
            "scene_bindings": [{"slot_key": "hook", "accepted_scene_id": accepted_scene["id"]}],
        },
    )
    assert assembly.status_code == 201
    assembly_id = assembly.json()["id"]
    assert assembly.json()["complete"] is True

    render = client.post("/api/v1/render-jobs", json={"assembly_id": assembly_id})
    assert render.status_code == 201
    assert render.json()["status"] == "completed"

    history = client.get("/api/v1/render-history")
    assert history.status_code == 200
    assert len(history.json()) == 1
    assert history.json()[0]["template_id"] == template_id

