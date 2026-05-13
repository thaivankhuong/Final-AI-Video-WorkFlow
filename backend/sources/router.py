from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.dependencies import get_db_session
from backend.sources.schemas import SourceCreate, SourceRead, SourceUpdate
from backend.sources.service import DuplicateSourceNameError, SourceNotFoundError, SourceService

router = APIRouter(tags=["sources"])


def _to_read_model(source) -> SourceRead:
    return SourceRead.model_validate(
        {
            "id": source.id,
            "name": source.name,
            "source_type": source.source_type,
            "base_url": source.base_url,
            "config": source.config_json,
            "is_enabled": source.is_enabled,
            "created_at": source.created_at,
            "updated_at": source.updated_at,
        }
    )


@router.get("/sources", response_model=list[SourceRead])
def list_sources(session: Session = Depends(get_db_session)) -> list[SourceRead]:
    service = SourceService(session)
    return [_to_read_model(source) for source in service.list_sources()]


@router.post("/sources", response_model=SourceRead, status_code=status.HTTP_201_CREATED)
def create_source(payload: SourceCreate, session: Session = Depends(get_db_session)) -> SourceRead:
    service = SourceService(session)
    try:
        return _to_read_model(service.create_source(payload))
    except DuplicateSourceNameError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Source name already exists") from exc


@router.patch("/sources/{source_id}", response_model=SourceRead)
def update_source(source_id: str, payload: SourceUpdate, session: Session = Depends(get_db_session)) -> SourceRead:
    service = SourceService(session)
    try:
        return _to_read_model(service.update_source(source_id, payload))
    except SourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found") from exc
    except DuplicateSourceNameError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Source name already exists") from exc


@router.post("/sources/{source_id}/disable", response_model=SourceRead)
def disable_source(source_id: str, session: Session = Depends(get_db_session)) -> SourceRead:
    service = SourceService(session)
    try:
        return _to_read_model(service.disable_source(source_id))
    except SourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found") from exc
