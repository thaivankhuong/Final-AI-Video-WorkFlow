from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Request, status

from backend.full_workflow.schemas import FullWorkflowJobRead, FullWorkflowStartRequest
from backend.full_workflow.service import FullWorkflowService
from backend.workflow_store import WorkflowStore

router = APIRouter(tags=["full-workflow"])


def _service(request: Request) -> FullWorkflowService:
    root = request.app.state.project_root
    return FullWorkflowService(store=WorkflowStore(root), project_root=root)


@router.post("/full-workflow/start", response_model=FullWorkflowJobRead, status_code=status.HTTP_202_ACCEPTED)
def start_full_workflow(payload: FullWorkflowStartRequest, request: Request) -> FullWorkflowJobRead:
    # Compatibility endpoint. New step-by-step control should use /workflow-runs.
    run_date = payload.date or datetime.now().strftime("%Y-%m-%d")
    return _service(request).start(run_date=run_date, planner=payload.planner)


@router.get("/full-workflow/status", response_model=FullWorkflowJobRead)
def get_full_workflow_status(request: Request) -> FullWorkflowJobRead:
    return _service(request).get()
