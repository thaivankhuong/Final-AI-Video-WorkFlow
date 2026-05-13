from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

DecisionAction = Literal["approve", "reject"]
PreviewStatus = Literal["completed", "failed"]


class SceneDraftCreate(BaseModel):
    article_id: str
    script_draft_id: str
    script_revision_id: str
    image_asset_ids: list[str] = Field(default_factory=list)
    music_asset_id: str | None = None
    html: str = Field(min_length=1)
    render_spec: dict


class SceneRevisionCreate(BaseModel):
    html: str = Field(min_length=1)
    render_spec: dict


class ScenePreviewCreate(BaseModel):
    revision_id: str
    status: PreviewStatus = "completed"
    artifact_path: str | None = None
    error: str | None = None


class SceneDecisionCreate(BaseModel):
    revision_id: str
    action: DecisionAction
    reason: str | None = None


class SceneRevisionRead(BaseModel):
    id: str
    version: int
    html: str
    render_spec: dict
    created_at: str


class ScenePreviewRead(BaseModel):
    id: str
    revision_id: str
    status: PreviewStatus
    artifact_path: str | None
    error: str | None
    created_at: str


class SceneDraftRead(BaseModel):
    id: str
    article_id: str
    script_draft_id: str
    script_revision_id: str
    image_asset_ids: list[str]
    music_asset_id: str | None
    status: str
    created_at: str
    revisions: list[SceneRevisionRead]
    previews: list[ScenePreviewRead]


class AcceptedSceneRead(BaseModel):
    id: str
    scene_draft_id: str
    revision_id: str
    article_id: str
    script_draft_id: str
    tags: list[str]
    approved_at: str

