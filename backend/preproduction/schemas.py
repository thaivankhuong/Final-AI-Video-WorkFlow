from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

AssetType = Literal["image", "music"]
TtsStatus = Literal["pending", "completed", "failed"]


class ScriptDraftCreate(BaseModel):
    article_id: str
    title: str = Field(min_length=1)
    content: str = Field(min_length=1)


class ScriptRevisionCreate(BaseModel):
    content: str = Field(min_length=1)


class ScriptRevisionRead(BaseModel):
    id: str
    version: int
    content: str
    created_at: str


class ScriptDraftRead(BaseModel):
    id: str
    article_id: str
    title: str
    created_at: str
    revisions: list[ScriptRevisionRead]


class TtsRenderCreate(BaseModel):
    script_draft_id: str
    script_revision_id: str
    voice_profile: str = Field(min_length=1)


class TtsRenderRead(BaseModel):
    id: str
    script_draft_id: str
    script_revision_id: str
    voice_profile: str
    status: TtsStatus
    artifact_path: str | None
    error: str | None
    created_at: str


class AssetCreate(BaseModel):
    name: str = Field(min_length=1)
    source: str = Field(min_length=1)
    preview_path: str = Field(min_length=1)
    tags: list[str] = Field(default_factory=list)


class AssetSelectionUpdate(BaseModel):
    selected: bool


class AssetRead(BaseModel):
    id: str
    asset_type: AssetType
    name: str
    source: str
    preview_path: str
    tags: list[str]
    selected: bool
    created_at: str


class PreproductionOperatorFlowRead(BaseModel):
    article_id: str
    approved_for_preproduction: bool
    script_drafts: list[ScriptDraftRead]
    latest_tts: TtsRenderRead | None
    selected_images: list[AssetRead]
    selected_music: list[AssetRead]
    ready_for_scene_generation: bool

