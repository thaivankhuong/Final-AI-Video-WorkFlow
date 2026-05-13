from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.sources.models import Source
from backend.sources.schemas import SourceCreate, SourceUpdate


class DuplicateSourceNameError(Exception):
    """Raised when a source name already exists."""


class SourceNotFoundError(Exception):
    """Raised when a source record cannot be found."""


class SourceService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_sources(self) -> list[Source]:
        return list(self.session.scalars(select(Source).order_by(Source.created_at.desc(), Source.name.asc())))

    def create_source(self, payload: SourceCreate) -> Source:
        source = Source(
            name=payload.name,
            source_type=payload.source_type,
            base_url=payload.base_url,
            config_json=payload.config,
        )
        self.session.add(source)
        return self._commit(source)

    def update_source(self, source_id: str, payload: SourceUpdate) -> Source:
        source = self._get_or_raise(source_id)
        changes = payload.model_dump(exclude_unset=True)
        if "name" in changes:
            source.name = changes["name"]
        if "source_type" in changes:
            source.source_type = changes["source_type"]
        if "base_url" in changes:
            source.base_url = changes["base_url"]
        if "config" in changes:
            source.config_json = changes["config"]
        if "is_enabled" in changes:
            source.is_enabled = changes["is_enabled"]
        return self._commit(source)

    def disable_source(self, source_id: str) -> Source:
        source = self._get_or_raise(source_id)
        source.is_enabled = False
        return self._commit(source)

    def _get_or_raise(self, source_id: str) -> Source:
        source = self.session.get(Source, source_id)
        if source is None:
            raise SourceNotFoundError(source_id)
        return source

    def _commit(self, source: Source) -> Source:
        try:
            self.session.commit()
        except IntegrityError as exc:
            self.session.rollback()
            raise DuplicateSourceNameError from exc
        self.session.refresh(source)
        return source
