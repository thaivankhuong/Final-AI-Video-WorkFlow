from __future__ import annotations

from pydantic import BaseModel, Field


class TemplateSlot(BaseModel):
    slot_key: str = Field(min_length=1)
    scene_type: str = Field(min_length=1)


class TemplateCreate(BaseModel):
    name: str = Field(min_length=1)
    slots: list[TemplateSlot] = Field(min_length=1)


class TemplateRevisionCreate(BaseModel):
    slots: list[TemplateSlot] = Field(min_length=1)


class TemplateRevisionRead(BaseModel):
    id: str
    version: int
    slots: list[TemplateSlot]
    created_at: str


class TemplateRead(BaseModel):
    id: str
    name: str
    created_at: str
    revisions: list[TemplateRevisionRead]


class SceneBinding(BaseModel):
    slot_key: str = Field(min_length=1)
    accepted_scene_id: str = Field(min_length=1)


class VideoAssemblyCreate(BaseModel):
    template_id: str
    title: str = Field(min_length=1)
    scene_bindings: list[SceneBinding] = Field(min_length=1)


class VideoAssemblyRead(BaseModel):
    id: str
    template_id: str
    title: str
    scene_bindings: list[SceneBinding]
    complete: bool
    created_at: str


class RenderJobCreate(BaseModel):
    assembly_id: str


class RenderJobRead(BaseModel):
    id: str
    assembly_id: str
    status: str
    artifact_path: str | None
    created_at: str


class RenderHistoryItem(BaseModel):
    render_job_id: str
    assembly_id: str
    template_id: str
    artifact_path: str | None
    status: str
    created_at: str

