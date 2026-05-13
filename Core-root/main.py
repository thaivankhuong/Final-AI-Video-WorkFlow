from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from backend.app.database import create_engine_from_settings, create_session_factory
from backend.app.settings import Settings
from backend.articles.router import router as articles_router
from backend.crawls.router import router as crawl_runs_router
from backend.crawls.runner import DailyAiNewsRunner
from backend.full_workflow.router import router as full_workflow_router
from backend.preproduction_runs.router import router as preproduction_runs_router
from backend.preproduction.router import router as preproduction_router
from backend.scene_library.router import router as scene_library_router
from backend.sources.router import router as sources_router
from backend.summary_reviews.router import router as summary_reviews_router
from backend.ui.router import STATIC_DIR as UI_STATIC_DIR
from backend.ui.router import router as ui_router
from backend.video_assembly.router import router as video_assembly_router
from backend.workflow_runs.router import router as workflow_runs_router


def create_app(settings: Settings | None = None) -> FastAPI:
    app_settings = settings or Settings.from_env()
    app = FastAPI(title=app_settings.app_name)
    engine = create_engine_from_settings(app_settings)
    app.state.settings = app_settings
    app.state.engine = engine
    app.state.session_factory = create_session_factory(engine)
    app.state.project_root = None
    app.state.crawl_runner = None

    if app.state.project_root is None:
        app.state.project_root = Path(__file__).resolve().parents[2]
    if app.state.crawl_runner is None:
        app.state.crawl_runner = DailyAiNewsRunner(app.state.project_root)

    @app.get(f"{app_settings.api_prefix}/health")
    def healthcheck() -> dict[str, str]:
        return {
            "status": "ok",
            "service": app_settings.service_name,
            "environment": app_settings.app_env,
        }

    app.include_router(sources_router, prefix=app_settings.api_prefix)
    app.include_router(crawl_runs_router, prefix=app_settings.api_prefix)
    app.include_router(articles_router, prefix=app_settings.api_prefix)
    app.include_router(summary_reviews_router, prefix=app_settings.api_prefix)
    app.include_router(preproduction_runs_router, prefix=app_settings.api_prefix)
    app.include_router(full_workflow_router, prefix=app_settings.api_prefix)
    app.include_router(workflow_runs_router, prefix=app_settings.api_prefix)
    app.include_router(preproduction_router, prefix=app_settings.api_prefix)
    app.include_router(scene_library_router, prefix=app_settings.api_prefix)
    app.include_router(video_assembly_router, prefix=app_settings.api_prefix)
    app.include_router(ui_router)
    app.mount("/ui-assets", StaticFiles(directory=UI_STATIC_DIR), name="ui-assets")

    return app


app = create_app()
