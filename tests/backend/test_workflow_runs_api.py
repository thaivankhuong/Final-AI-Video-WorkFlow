import time
from pathlib import Path

from tests.backend.test_crawl_runs_api import _build_client, _migrate_database


def _wait_for_step_completion(client, run_id: str, step_key: str, timeout_s: float = 5.0) -> dict:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        payload = client.get(f"/api/v1/workflow-runs/{run_id}").json()
        step = next(item for item in payload["steps"] if item["step_key"] == step_key)
        if step["status"] in {"completed", "failed"}:
            return payload
        time.sleep(0.05)
    raise AssertionError(f"Step {step_key} did not finish in time")


def test_workflow_sources_and_presets_are_listed(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    sources = client.get("/api/v1/workflow-sources")
    assert sources.status_code == 200
    assert any(item["name"] == "openai" for item in sources.json())

    preset = client.post(
        "/api/v1/workflow-presets",
        json={
            "name": "Editorial preset",
            "mode": "source_run",
            "source_name": "openai",
            "step_configs": {"step2_scene_plan": {"planner": "mmx_editorial", "mmx_model": "MiniMax-M2.7"}},
        },
    )
    assert preset.status_code == 201

    presets = client.get("/api/v1/workflow-presets")
    assert presets.status_code == 200
    assert len(presets.json()) == 1


def test_manual_workflow_run_step0_executes_and_persists_bundle(tmp_path: Path, monkeypatch) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    monkeypatch.setattr(
        "backend.workflow_runs.service.generate_script",
        lambda article, target_duration_min=2.0: "Line one. Line two.",
    )
    monkeypatch.setattr(
        "backend.workflow_runs.service.split_into_segments",
        lambda script: [
            {"index": 1, "text": "Line one.", "start_word": 0, "word_count": 2, "estimated_duration_sec": 1.2},
            {"index": 2, "text": "Line two.", "start_word": 2, "word_count": 2, "estimated_duration_sec": 1.2},
        ],
    )

    run = client.post(
        "/api/v1/workflow-runs",
        json={
            "date": "2026-05-12",
            "mode": "manual_article_seed",
            "manual_article": {
                "title": "Manual OpenAI article",
                "url": "https://example.com/manual-openai",
                "source": "openai",
                "summary": "Manual summary",
                "content": "Manual content body",
            },
        },
    )
    assert run.status_code == 201
    run_id = run.json()["run_id"]

    started = client.post(f"/api/v1/workflow-runs/{run_id}/steps/step0_intake/run")
    assert started.status_code == 200

    payload = _wait_for_step_completion(client, run_id, "step0_intake")
    step0 = next(item for item in payload["steps"] if item["step_key"] == "step0_intake")
    assert step0["status"] == "completed"
    assert step0["output_snapshot"]["selected_article"]["title"] == "Manual OpenAI article"
    assert step0["output_snapshot"]["latest_run_path"].endswith("latest-run.json")


def test_step_config_update_invalidates_downstream_steps(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    run = client.post(
        "/api/v1/workflow-runs",
        json={
            "date": "2026-05-12",
            "mode": "manual_article_seed",
            "manual_article": {
                "title": "Manual article",
                "url": "https://example.com/manual",
                "source": "openai",
                "summary": "Manual summary",
                "content": "Manual content body",
            },
        },
    ).json()

    updated = client.patch(
        f"/api/v1/workflow-runs/{run['run_id']}/steps/step2_scene_plan/config",
        json={"config": {"planner": "mmx_editorial", "mmx_model": "MiniMax-M2.7"}},
    )
    assert updated.status_code == 200
    payload = updated.json()
    step2 = next(item for item in payload["steps"] if item["step_key"] == "step2_scene_plan")
    step3 = next(item for item in payload["steps"] if item["step_key"] == "step3_tts")
    assert step2["config"]["planner"] == "mmx_editorial"
    assert step3["invalidated"] is True


def test_running_out_of_order_step_is_blocked(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    run = client.post(
        "/api/v1/workflow-runs",
        json={"date": "2026-05-12", "mode": "source_run", "source_name": "openai"},
    ).json()

    blocked = client.post(f"/api/v1/workflow-runs/{run['run_id']}/steps/step2_scene_plan/run")
    assert blocked.status_code == 400
    assert "Previous step must complete" in blocked.json()["detail"]

