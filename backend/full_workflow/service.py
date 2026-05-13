from __future__ import annotations

import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from threading import Lock, Thread
from uuid import uuid4

from backend.full_workflow.schemas import FullWorkflowJobRead, PlannerType
from backend.workflow_store import WorkflowStore


class FullWorkflowService:
    """
    Legacy one-click runner.

    This service intentionally keeps the old "run everything in sequence" behavior
    for compatibility, while the new step-by-step orchestration lives under
    backend.workflow_runs.
    """
    _RUN_LOCK = Lock()

    def __init__(self, store: WorkflowStore, project_root: Path) -> None:
        self.store = store
        self.project_root = project_root

    def start(self, *, run_date: str, planner: PlannerType) -> FullWorkflowJobRead:
        current = self._load_job()
        if current["status"] == "running":
            return FullWorkflowJobRead.model_validate(current)

        steps = self._steps(run_date, planner)
        job = {
            "job_id": str(uuid4()),
            "status": "running",
            "date": run_date,
            "planner": planner,
            "current_step_index": 0,
            "total_steps": len(steps),
            "current_step_label": None,
            "started_at": self._now(),
            "ended_at": None,
            "error": None,
            "logs": [],
        }
        self.store.save("full_workflow", job)
        worker = Thread(target=self._run, args=(job["job_id"], steps), daemon=True)
        worker.start()
        return FullWorkflowJobRead.model_validate(job)

    def get(self) -> FullWorkflowJobRead:
        return FullWorkflowJobRead.model_validate(self._load_job())

    def _run(self, job_id: str, steps: list[tuple[str, list[str]]]) -> None:
        with self._RUN_LOCK:
            for index, (label, command) in enumerate(steps, start=1):
                job = self._load_job()
                if job["job_id"] != job_id:
                    return
                job["current_step_index"] = index
                job["current_step_label"] = label
                job["logs"].append(f"[{self._now()}] start: {label}")
                self.store.save("full_workflow", job)
                result = subprocess.run(command, cwd=self.project_root, capture_output=True, text=True)
                if result.returncode != 0:
                    job["status"] = "failed"
                    job["ended_at"] = self._now()
                    job["error"] = f"{label} failed (code {result.returncode})"
                    if result.stderr:
                        job["logs"].append(result.stderr.strip()[-4000:])
                    self.store.save("full_workflow", job)
                    return
                job["logs"].append(f"[{self._now()}] done: {label}")
                if result.stdout:
                    trimmed = result.stdout.strip()
                    if trimmed:
                        job["logs"].append(trimmed[-1500:])
                self.store.save("full_workflow", job)

            job = self._load_job()
            if job["job_id"] == job_id:
                job["status"] = "completed"
                job["ended_at"] = self._now()
                self.store.save("full_workflow", job)

    def _steps(self, run_date: str, planner: PlannerType) -> list[tuple[str, list[str]]]:
        python = sys.executable
        steps = [
            ("Phase 1: Daily AI news intake", [python, "-m", "content.scripts.daily_ai_news"]),
            ("Step 01: Build video input", [python, "scripts/01_build_video_input.py", "--date", run_date]),
            (
                "Step 02: Build scene plan",
                [python, "scripts/02_build_scene_plan.py", "--date", run_date, "--planner", planner],
            ),
            ("Step 03: Generate TTS", [python, "scripts/03_generate_tts.py", "--date", run_date]),
            ("Step 04: Build caption timeline", [python, "scripts/04_build_caption_timeline.py", "--date", run_date]),
            ("Step 05: Build visual manifest", [python, "scripts/05_build_visual_manifest.py", "--date", run_date]),
            ("Step 06: Select audio assets", [python, "scripts/06_select_audio_assets.py", "--date", run_date]),
            ("Step 07: Build master timeline", [python, "scripts/07_build_master_timeline.py", "--date", run_date]),
            (
                "Step 08: Generate Remotion renderer",
                [python, "scripts/08_generate_remotion_renderer.py", "--date", run_date],
            ),
            ("Step 09: Render video", [python, "scripts/09_render_video.py", "--date", run_date]),
        ]
        return steps

    def _load_job(self) -> dict:
        return self.store.load(
            "full_workflow",
            {
                "job_id": "",
                "status": "idle",
                "date": "",
                "planner": "heuristic",
                "current_step_index": 0,
                "total_steps": 0,
                "current_step_label": None,
                "started_at": "",
                "ended_at": None,
                "error": None,
                "logs": [],
            },
        )

    @staticmethod
    def _now() -> str:
        return datetime.now(UTC).isoformat()
