from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from backend.workflow_runs.schemas import (
    WorkflowPresetCreate,
    WorkflowPresetRead,
    WorkflowRunCreate,
    WorkflowRunRead,
    WorkflowRunUpdate,
    WorkflowSourceRead,
    WorkflowStepConfigUpdate,
    WorkflowStepInputUpdate,
)
from backend.workflow_runs.service import WorkflowRunError, WorkflowRunService
from backend.workflow_store import WorkflowStore

router = APIRouter(tags=["workflow-runs"])


def _service(request: Request) -> WorkflowRunService:
    root = request.app.state.project_root
    return WorkflowRunService(WorkflowStore(root), root)


@router.get("/workflow-sources", response_model=list[WorkflowSourceRead])
def list_workflow_sources(request: Request) -> list[WorkflowSourceRead]:
    return [WorkflowSourceRead.model_validate(item) for item in _service(request).list_sources()]


@router.post("/workflow-runs", response_model=WorkflowRunRead, status_code=status.HTTP_201_CREATED)
def create_workflow_run(payload: WorkflowRunCreate, request: Request) -> WorkflowRunRead:
    try:
        return _service(request).create_run(payload)
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/workflow-runs", response_model=list[WorkflowRunRead])
def list_workflow_runs(request: Request) -> list[WorkflowRunRead]:
    return _service(request).list_runs()


@router.get("/workflow-runs/{run_id}", response_model=WorkflowRunRead)
def get_workflow_run(run_id: str, request: Request) -> WorkflowRunRead:
    try:
        return _service(request).get_run(run_id)
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.patch("/workflow-runs/{run_id}", response_model=WorkflowRunRead)
def update_workflow_run(run_id: str, payload: WorkflowRunUpdate, request: Request) -> WorkflowRunRead:
    try:
        return _service(request).update_run(run_id, payload.model_dump(exclude_none=True))
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.patch("/workflow-runs/{run_id}/steps/{step_key}/config", response_model=WorkflowRunRead)
def update_workflow_step_config(
    run_id: str,
    step_key: str,
    payload: WorkflowStepConfigUpdate,
    request: Request,
) -> WorkflowRunRead:
    try:
        return _service(request).update_step_config(run_id, step_key, payload.config)
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.patch("/workflow-runs/{run_id}/steps/{step_key}/input", response_model=WorkflowRunRead)
def update_workflow_step_input(
    run_id: str,
    step_key: str,
    payload: WorkflowStepInputUpdate,
    request: Request,
) -> WorkflowRunRead:
    try:
        return _service(request).update_step_input(run_id, step_key, payload.input_snapshot)
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/workflow-runs/{run_id}/steps/{step_key}/run", response_model=WorkflowRunRead)
def run_workflow_step(run_id: str, step_key: str, request: Request) -> WorkflowRunRead:
    try:
        return _service(request).run_step(run_id, step_key)
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/workflow-runs/{run_id}/steps/{step_key}/reset", response_model=WorkflowRunRead)
def reset_workflow_step(run_id: str, step_key: str, request: Request) -> WorkflowRunRead:
    try:
        return _service(request).reset_step(run_id, step_key)
    except WorkflowRunError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/workflow-presets", response_model=WorkflowPresetRead, status_code=status.HTTP_201_CREATED)
def create_workflow_preset(payload: WorkflowPresetCreate, request: Request) -> WorkflowPresetRead:
    return _service(request).create_preset(payload)


@router.get("/workflow-presets", response_model=list[WorkflowPresetRead])
def list_workflow_presets(request: Request) -> list[WorkflowPresetRead]:
    return _service(request).list_presets()

