from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from backend.preproduction_runs.schemas import PreproductionRunDetailRead, PreproductionRunRead
from backend.preproduction_runs.service import PreproductionRunNotFoundError, PreproductionRunService

router = APIRouter(tags=["preproduction-runs"])


@router.get("/preproduction-runs", response_model=list[PreproductionRunRead])
def list_preproduction_runs(request: Request) -> list[PreproductionRunRead]:
    service = PreproductionRunService(request.app.state.project_root)
    return [PreproductionRunRead.model_validate(run) for run in service.list_runs()]


@router.get("/preproduction-runs/{date}/{run_stem}", response_model=PreproductionRunDetailRead)
def get_preproduction_run(date: str, run_stem: str, request: Request) -> PreproductionRunDetailRead:
    service = PreproductionRunService(request.app.state.project_root)
    try:
        return PreproductionRunDetailRead.model_validate(service.get_run(date, run_stem))
    except PreproductionRunNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preproduction run not found") from exc
