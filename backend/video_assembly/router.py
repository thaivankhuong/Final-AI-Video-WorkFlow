from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from backend.video_assembly.schemas import (
    RenderHistoryItem,
    RenderJobCreate,
    RenderJobRead,
    TemplateCreate,
    TemplateRead,
    TemplateRevisionCreate,
    VideoAssemblyCreate,
    VideoAssemblyRead,
)
from backend.video_assembly.service import VideoAssemblyError, VideoAssemblyService
from backend.workflow_store import WorkflowStore

router = APIRouter(tags=["video-assembly"])


def _service(request: Request) -> VideoAssemblyService:
    root = request.app.state.project_root
    return VideoAssemblyService(WorkflowStore(root), str(root))


@router.post("/templates", response_model=TemplateRead, status_code=status.HTTP_201_CREATED)
def create_template(payload: TemplateCreate, request: Request) -> TemplateRead:
    try:
        return _service(request).create_template(payload)
    except VideoAssemblyError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/templates", response_model=list[TemplateRead])
def list_templates(request: Request) -> list[TemplateRead]:
    return _service(request).list_templates()


@router.post("/templates/{template_id}/revisions", response_model=TemplateRead)
def add_template_revision(template_id: str, payload: TemplateRevisionCreate, request: Request) -> TemplateRead:
    try:
        return _service(request).add_template_revision(template_id, payload)
    except VideoAssemblyError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/video-assemblies", response_model=VideoAssemblyRead, status_code=status.HTTP_201_CREATED)
def create_video_assembly(payload: VideoAssemblyCreate, request: Request) -> VideoAssemblyRead:
    try:
        return _service(request).create_video_assembly(payload)
    except VideoAssemblyError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/video-assemblies", response_model=list[VideoAssemblyRead])
def list_video_assemblies(request: Request) -> list[VideoAssemblyRead]:
    return _service(request).list_assemblies()


@router.post("/render-jobs", response_model=RenderJobRead, status_code=status.HTTP_201_CREATED)
def create_render_job(payload: RenderJobCreate, request: Request) -> RenderJobRead:
    try:
        return _service(request).create_render_job(payload)
    except VideoAssemblyError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/render-jobs", response_model=list[RenderJobRead])
def list_render_jobs(request: Request) -> list[RenderJobRead]:
    return _service(request).list_render_jobs()


@router.get("/render-history", response_model=list[RenderHistoryItem])
def list_render_history(request: Request) -> list[RenderHistoryItem]:
    return _service(request).render_history()

