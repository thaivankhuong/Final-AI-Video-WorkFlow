from collections.abc import Iterator

from fastapi import Request
from sqlalchemy.orm import Session

from backend.app.database import session_scope


def get_db_session(request: Request) -> Iterator[Session]:
    session_factory = request.app.state.session_factory
    yield from session_scope(session_factory)
