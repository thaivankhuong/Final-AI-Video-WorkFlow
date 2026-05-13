from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Any


class WorkflowStore:
    def __init__(self, project_root: Path) -> None:
        self._root = project_root / "workflow_data"
        self._root.mkdir(parents=True, exist_ok=True)
        self._lock = Lock()

    def load(self, name: str, default: Any) -> Any:
        path = self._root / f"{name}.json"
        if not path.exists():
            return default
        return json.loads(path.read_text(encoding="utf-8"))

    def save(self, name: str, payload: Any) -> None:
        path = self._root / f"{name}.json"
        with self._lock:
            path.write_text(json.dumps(payload, ensure_ascii=True, indent=2), encoding="utf-8")
