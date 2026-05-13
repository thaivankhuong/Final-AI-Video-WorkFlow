from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import FileResponse

router = APIRouter(tags=["ui"])

STATIC_DIR = Path(__file__).resolve().parent / "static"


@router.get("/")
def get_dashboard() -> FileResponse:
    return FileResponse(STATIC_DIR / "dashboard.html")


@router.get("/ui/preproduction-runs")
def get_preproduction_runs_ui() -> FileResponse:
    return FileResponse(STATIC_DIR / "preproduction-runs.html")


@router.get("/ui/workflow-studio")
def get_workflow_studio_ui() -> FileResponse:
    return FileResponse(STATIC_DIR / "workflow-studio.html")


@router.get("/ui/newworkflow-atom")
def get_newworkflow_atom_ui() -> FileResponse:
    return FileResponse(STATIC_DIR / "newworkflow-atom.html")
