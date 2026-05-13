import json
from pathlib import Path

from fastapi.testclient import TestClient

from tests.backend.test_crawl_runs_api import _build_client, _migrate_database


def _write_preproduction_run(project_root: Path, *, date: str, run_stem: str) -> Path:
    run_dir = project_root / "output" / "daily-ai-news" / date / run_stem
    (run_dir / "captions").mkdir(parents=True, exist_ok=True)
    (run_dir / "tts").mkdir(parents=True, exist_ok=True)

    (run_dir / "video_input.json").write_text(json.dumps({"article": {"title": "How enterprises are scaling AI"}}), encoding="utf-8")
    (run_dir / "scene_plan.json").write_text(
        json.dumps(
            {
                "article": {
                    "title": "How enterprises are scaling AI",
                    "source": "openai",
                    "publishedAt": "2026-05-11T10:00:00+00:00",
                    "url": "https://openai.com/business/guides-and-resources/how-enterprises-are-scaling-ai",
                    "summary": "How enterprises scale AI through trust and workflow design.",
                },
                "scenes": [
                    {
                        "sceneId": "scene_001",
                        "sceneIndex": 1,
                        "sceneType": "hook",
                        "screenText": "Trust starts here",
                        "spokenText": "Operators need to understand how AI works.",
                        "duration": {"estimatedDurationMs": 5000},
                    }
                ]
                * 10,
                "planner": {
                    "type": "mmx_editorial",
                    "stage": "editorial_primary",
                    "warnings": [
                        "scene scene_001 spokenText may still be too prose-heavy",
                        "narrative validator score=36 errors=0 warnings=16",
                    ],
                },
            }
        ),
        encoding="utf-8",
    )
    (run_dir / "tts_manifest.json").write_text(json.dumps({"scenes": [{"sceneId": "scene_001", "durationMs": 4200}]}), encoding="utf-8")
    (run_dir / "captions" / "caption_timeline.json").write_text(json.dumps({"captions": []}), encoding="utf-8")
    (run_dir / "visual_manifest.json").write_text(json.dumps({"pages": []}), encoding="utf-8")
    (run_dir / "selected_audio_plan.json").write_text(json.dumps({"tracks": []}), encoding="utf-8")
    (run_dir / "master_timeline.json").write_text(json.dumps({"pages": []}), encoding="utf-8")
    (run_dir / "metadata.json").write_text(json.dumps({"templateId": "DailyAiNewsDynamicV15"}), encoding="utf-8")
    (run_dir / "final-sample.mp4").write_text("video", encoding="utf-8")
    return run_dir


def test_list_preproduction_runs_exposes_verified_outputs(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    project_root = client.app.state.project_root
    _write_preproduction_run(project_root, date="2026-05-11", run_stem="005__134707__openai__how-enterprises-are-scaling-ai")

    response = client.get("/api/v1/preproduction-runs")

    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == 1
    assert payload[0]["date"] == "2026-05-11"
    assert payload[0]["run_stem"] == "005__134707__openai__how-enterprises-are-scaling-ai"
    assert payload[0]["scene_count"] == 10
    assert payload[0]["planner_type"] == "mmx_editorial"
    assert payload[0]["template_id"] == "DailyAiNewsDynamicV15"
    assert payload[0]["has_final_video"] is True


def test_get_preproduction_run_detail_exposes_artifact_paths(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)
    project_root = client.app.state.project_root
    run_dir = _write_preproduction_run(project_root, date="2026-05-11", run_stem="005__134707__openai__how-enterprises-are-scaling-ai")

    response = client.get("/api/v1/preproduction-runs/2026-05-11/005__134707__openai__how-enterprises-are-scaling-ai")

    assert response.status_code == 200
    payload = response.json()
    assert payload["date"] == "2026-05-11"
    assert payload["run_stem"] == "005__134707__openai__how-enterprises-are-scaling-ai"
    assert payload["run_dir"] == str(run_dir)
    assert payload["artifacts"]["scene_plan"].endswith("scene_plan.json")
    assert payload["artifacts"]["master_timeline"].endswith("master_timeline.json")
    assert payload["artifacts"]["final_video"].endswith("final-sample.mp4")
    assert payload["planner"]["type"] == "mmx_editorial"
    assert payload["planner"]["stage"] == "editorial_primary"
    assert payload["article"]["title"] == "How enterprises are scaling AI"
    assert payload["article"]["source"] == "openai"
    assert payload["planner_warning_count"] == 2
    assert payload["planner_warnings"] == [
        "scene scene_001 spokenText may still be too prose-heavy",
        "narrative validator score=36 errors=0 warnings=16",
    ]
    assert payload["scene_outline"][0] == {
        "scene_id": "scene_001",
        "scene_index": 1,
        "scene_type": "hook",
        "headline": "Trust starts here",
        "spoken_text": "Operators need to understand how AI works.",
        "estimated_duration_ms": 5000,
    }


def test_get_preproduction_run_detail_returns_not_found_for_unknown_run(tmp_path: Path) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    response = client.get("/api/v1/preproduction-runs/2026-05-11/missing-run")

    assert response.status_code == 404
    assert response.json()["detail"] == "Preproduction run not found"
