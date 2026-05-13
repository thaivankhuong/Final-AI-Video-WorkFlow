from __future__ import annotations

from pydantic import BaseModel


class PreproductionRunArticleRead(BaseModel):
    title: str | None
    source: str | None
    published_at: str | None
    url: str | None
    summary: str | None


class PreproductionRunSceneOutlineRead(BaseModel):
    scene_id: str
    scene_index: int | None
    scene_type: str | None
    headline: str | None
    spoken_text: str | None
    estimated_duration_ms: int | None


class PreproductionRunRead(BaseModel):
    date: str
    run_stem: str
    scene_count: int
    planner_type: str | None
    template_id: str | None
    has_final_video: bool


class PreproductionRunDetailRead(PreproductionRunRead):
    run_dir: str
    artifacts: dict[str, str]
    planner: dict
    article: PreproductionRunArticleRead
    planner_warning_count: int
    planner_warnings: list[str]
    scene_outline: list[PreproductionRunSceneOutlineRead]
