from pathlib import Path

from tests.backend.test_crawl_runs_api import _build_client, _migrate_database


def test_full_workflow_start_and_status_endpoints(tmp_path: Path, monkeypatch) -> None:
    client = _build_client(tmp_path)
    _migrate_database(client)

    class Result:
        returncode = 0
        stdout = "ok"
        stderr = ""

    monkeypatch.setattr("backend.full_workflow.service.subprocess.run", lambda *args, **kwargs: Result())

    start = client.post("/api/v1/full-workflow/start", json={"date": "2026-05-12", "planner": "heuristic"})
    assert start.status_code == 202
    started = start.json()
    assert started["status"] in {"running", "completed"}
    assert started["date"] == "2026-05-12"
    assert started["planner"] == "heuristic"

    status = client.get("/api/v1/full-workflow/status")
    assert status.status_code == 200
    payload = status.json()
    assert payload["job_id"]
    assert payload["total_steps"] == 10
    assert payload["status"] in {"running", "completed"}

