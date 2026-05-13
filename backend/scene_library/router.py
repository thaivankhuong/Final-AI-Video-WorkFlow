from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from backend.scene_library.schemas import (
    AcceptedSceneRead,
    SceneDecisionCreate,
    SceneDraftCreate,
    SceneDraftRead,
    ScenePreviewCreate,
    SceneRevisionCreate,
)
from backend.scene_library.service import SceneLibraryError, SceneLibraryService
from backend.workflow_store import WorkflowStore

router = APIRouter(tags=["scene-library"])


def _service(request: Request) -> SceneLibraryService:
    return SceneLibraryService(WorkflowStore(request.app.state.project_root))


@router.post("/scenes/drafts", response_model=SceneDraftRead, status_code=status.HTTP_201_CREATED)
def create_scene_draft(payload: SceneDraftCreate, request: Request) -> SceneDraftRead:
    return _service(request).create_scene_draft(payload)


@router.get("/scenes/drafts", response_model=list[SceneDraftRead])
def list_scene_drafts(request: Request) -> list[SceneDraftRead]:
    return _service(request).list_scene_drafts()


@router.post("/scenes/drafts/{draft_id}/revisions", response_model=SceneDraftRead)
def add_scene_revision(draft_id: str, payload: SceneRevisionCreate, request: Request) -> SceneDraftRead:
    try:
        return _service(request).add_scene_revision(draft_id, payload)
    except SceneLibraryError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/scenes/drafts/{draft_id}/previews", response_model=SceneDraftRead)
def create_preview(draft_id: str, payload: ScenePreviewCreate, request: Request) -> SceneDraftRead:
    try:
        return _service(request).create_preview(draft_id, payload)
    except SceneLibraryError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/scenes/drafts/{draft_id}/decision", response_model=SceneDraftRead)
def decide_scene(draft_id: str, payload: SceneDecisionCreate, request: Request) -> SceneDraftRead:
    try:
        return _service(request).decide(draft_id, payload)
    except SceneLibraryError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/scenes/accepted", response_model=list[AcceptedSceneRead])
def list_accepted_scenes(request: Request, q: str | None = None) -> list[AcceptedSceneRead]:
    return _service(request).list_accepted_scenes(q)

