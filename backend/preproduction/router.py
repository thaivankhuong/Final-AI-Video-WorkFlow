from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.dependencies import get_db_session
from backend.preproduction.schemas import (
    AssetCreate,
    AssetRead,
    AssetSelectionUpdate,
    PreproductionOperatorFlowRead,
    ScriptDraftCreate,
    ScriptDraftRead,
    ScriptRevisionCreate,
    TtsRenderCreate,
    TtsRenderRead,
)
from backend.preproduction.service import PreproductionService, PreproductionWorkflowError
from backend.workflow_store import WorkflowStore

router = APIRouter(tags=["preproduction"])


def _service(request: Request, session: Session) -> PreproductionService:
    store = WorkflowStore(request.app.state.project_root)
    return PreproductionService(store=store, session=session, project_root=str(request.app.state.project_root))


@router.post("/scripts/drafts", response_model=ScriptDraftRead, status_code=status.HTTP_201_CREATED)
def create_script_draft(payload: ScriptDraftCreate, request: Request, session: Session = Depends(get_db_session)) -> ScriptDraftRead:
    try:
        return _service(request, session).create_script_draft(payload)
    except PreproductionWorkflowError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/scripts/drafts", response_model=list[ScriptDraftRead])
def list_script_drafts(request: Request, session: Session = Depends(get_db_session)) -> list[ScriptDraftRead]:
    return _service(request, session).list_script_drafts()


@router.post("/scripts/drafts/{draft_id}/revisions", response_model=ScriptDraftRead)
def add_script_revision(
    draft_id: str,
    payload: ScriptRevisionCreate,
    request: Request,
    session: Session = Depends(get_db_session),
) -> ScriptDraftRead:
    try:
        return _service(request, session).add_script_revision(draft_id, payload)
    except PreproductionWorkflowError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/tts/renders", response_model=TtsRenderRead, status_code=status.HTTP_201_CREATED)
def create_tts_render(payload: TtsRenderCreate, request: Request, session: Session = Depends(get_db_session)) -> TtsRenderRead:
    try:
        return _service(request, session).create_tts_render(payload)
    except PreproductionWorkflowError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/tts/renders", response_model=list[TtsRenderRead])
def list_tts_renders(request: Request, session: Session = Depends(get_db_session)) -> list[TtsRenderRead]:
    return _service(request, session).list_tts_renders()


@router.post("/assets/images", response_model=AssetRead, status_code=status.HTTP_201_CREATED)
def create_image_asset(payload: AssetCreate, request: Request, session: Session = Depends(get_db_session)) -> AssetRead:
    return _service(request, session).create_asset("image", payload)


@router.post("/assets/music", response_model=AssetRead, status_code=status.HTTP_201_CREATED)
def create_music_asset(payload: AssetCreate, request: Request, session: Session = Depends(get_db_session)) -> AssetRead:
    return _service(request, session).create_asset("music", payload)


@router.get("/assets/images", response_model=list[AssetRead])
def list_image_assets(request: Request, session: Session = Depends(get_db_session), tag: str | None = None) -> list[AssetRead]:
    return _service(request, session).list_assets("image", tag)


@router.get("/assets/music", response_model=list[AssetRead])
def list_music_assets(request: Request, session: Session = Depends(get_db_session), tag: str | None = None) -> list[AssetRead]:
    return _service(request, session).list_assets("music", tag)


@router.patch("/assets/{asset_id}/selection", response_model=AssetRead)
def update_asset_selection(
    asset_id: str,
    payload: AssetSelectionUpdate,
    request: Request,
    session: Session = Depends(get_db_session),
) -> AssetRead:
    try:
        return _service(request, session).update_asset_selection(asset_id, payload.selected)
    except PreproductionWorkflowError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/preproduction/operator-flow/{article_id}", response_model=PreproductionOperatorFlowRead)
def get_operator_flow(article_id: str, request: Request, session: Session = Depends(get_db_session)) -> PreproductionOperatorFlowRead:
    return _service(request, session).get_operator_flow(article_id)

