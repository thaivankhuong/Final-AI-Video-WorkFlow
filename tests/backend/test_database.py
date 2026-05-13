from backend.app.database import Base, create_engine_from_settings, create_session_factory
from backend.app.settings import Settings


def test_create_engine_uses_psycopg_driver_for_postgres() -> None:
    settings = Settings(database_url="postgresql://postgres:postgres@localhost:5432/ai_video_platform")

    engine = create_engine_from_settings(settings)

    assert engine.url.drivername == "postgresql+psycopg"
    assert engine.url.database == "ai_video_platform"


def test_create_session_factory_disables_autoflush_and_expire_on_commit() -> None:
    engine = create_engine_from_settings(Settings())

    session_factory = create_session_factory(engine)

    assert session_factory.kw["bind"] is engine
    assert session_factory.kw["autoflush"] is False
    assert session_factory.kw["expire_on_commit"] is False


def test_metadata_uses_consistent_naming_convention() -> None:
    assert Base.metadata.naming_convention["pk"] == "pk_%(table_name)s"
