from __future__ import annotations

import subprocess
import sys
from pathlib import Path


class DailyAiNewsRunner:
    def __init__(self, project_root: Path) -> None:
        self.project_root = project_root

    def run(self, *, run_date: str) -> dict:
        command = [sys.executable, "-m", "content.scripts.daily_ai_news"]
        result = subprocess.run(
            command,
            cwd=self.project_root,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        if result.returncode != 0:
            raise RuntimeError(result.stderr.strip() or result.stdout.strip() or "Crawl runner failed")

        latest_run_path = self.project_root / "content" / "scripts" / "daily-ai-news" / run_date / "latest-run.json"
        if not latest_run_path.exists():
            raise RuntimeError(f"Expected crawl artifact not found: {latest_run_path}")

        return {"latestRunPath": str(latest_run_path)}
