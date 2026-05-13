from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

JobStatus = Literal["idle", "running", "completed", "failed"]
PlannerType = Literal["heuristic", "mmx_editorial"]


class FullWorkflowStartRequest(BaseModel):
    date: str | None = None
    planner: PlannerType = "heuristic"


class FullWorkflowJobRead(BaseModel):
    job_id: str
    status: JobStatus
    date: str
    planner: PlannerType
    current_step_index: int
    total_steps: int
    current_step_label: str | None
    started_at: str
    ended_at: str | None
    error: str | None
    logs: list[str]

