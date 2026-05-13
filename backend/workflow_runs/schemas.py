from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

WorkflowRunMode = Literal["source_run", "manual_article_seed"]
WorkflowStepStatus = Literal["idle", "ready", "running", "completed", "failed", "blocked"]


class WorkflowSourceRead(BaseModel):
    name: str
    label: str
    source_type: str
    base_url: str


class WorkflowRunCreate(BaseModel):
    date: str
    mode: WorkflowRunMode = "source_run"
    source_name: str | None = None
    manual_article: dict[str, Any] = Field(default_factory=dict)
    preset_id: str | None = None


class WorkflowRunUpdate(BaseModel):
    mode: WorkflowRunMode | None = None
    source_name: str | None = None
    manual_article: dict[str, Any] | None = None


class WorkflowStepConfigUpdate(BaseModel):
    config: dict[str, Any]


class WorkflowStepInputUpdate(BaseModel):
    input_snapshot: dict[str, Any]


class WorkflowPresetCreate(BaseModel):
    name: str = Field(min_length=1)
    mode: WorkflowRunMode = "source_run"
    source_name: str | None = None
    manual_article: dict[str, Any] = Field(default_factory=dict)
    step_configs: dict[str, dict[str, Any]] = Field(default_factory=dict)


class WorkflowPresetRead(BaseModel):
    id: str
    name: str
    mode: WorkflowRunMode
    source_name: str | None
    manual_article: dict[str, Any]
    step_configs: dict[str, dict[str, Any]]
    created_at: str


class WorkflowStepRead(BaseModel):
    step_key: str
    step_index: int
    title: str
    status: WorkflowStepStatus
    config: dict[str, Any]
    input_snapshot: dict[str, Any]
    output_snapshot: dict[str, Any]
    invalidated: bool
    last_error: str | None
    started_at: str | None
    ended_at: str | None


class WorkflowRunRead(BaseModel):
    run_id: str
    date: str
    mode: WorkflowRunMode
    source_name: str | None
    manual_article: dict[str, Any]
    status: WorkflowStepStatus | Literal["completed"]
    current_step_key: str | None
    current_step_index: int
    last_error: str | None
    started_at: str
    ended_at: str | None
    steps: list[WorkflowStepRead]
    logs: list[str]

