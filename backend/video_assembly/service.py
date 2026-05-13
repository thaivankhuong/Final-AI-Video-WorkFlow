from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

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
from backend.workflow_store import WorkflowStore


class VideoAssemblyError(Exception):
    pass


class VideoAssemblyService:
    def __init__(self, store: WorkflowStore, project_root: str) -> None:
        self.store = store
        self.project_root = project_root

    def create_template(self, payload: TemplateCreate) -> TemplateRead:
        self._validate_slots([slot.model_dump() for slot in payload.slots])
        data = self._load()
        now = self._now()
        template = {
            "id": self._id(),
            "name": payload.name,
            "created_at": now,
            "revisions": [
                {
                    "id": self._id(),
                    "version": 1,
                    "slots": [slot.model_dump() for slot in payload.slots],
                    "created_at": now,
                }
            ],
        }
        data["templates"].append(template)
        self.store.save("video_assembly", data)
        return TemplateRead.model_validate(template)

    def add_template_revision(self, template_id: str, payload: TemplateRevisionCreate) -> TemplateRead:
        self._validate_slots([slot.model_dump() for slot in payload.slots])
        data = self._load()
        template = self._find_or_raise(data["templates"], template_id, "Template not found")
        template["revisions"].append(
            {
                "id": self._id(),
                "version": len(template["revisions"]) + 1,
                "slots": [slot.model_dump() for slot in payload.slots],
                "created_at": self._now(),
            }
        )
        self.store.save("video_assembly", data)
        return TemplateRead.model_validate(template)

    def list_templates(self) -> list[TemplateRead]:
        return [TemplateRead.model_validate(item) for item in self._load()["templates"]]

    def create_video_assembly(self, payload: VideoAssemblyCreate) -> VideoAssemblyRead:
        data = self._load()
        scene_data = self.store.load("scene_library", {"accepted_scenes": []})
        template = self._find_or_raise(data["templates"], payload.template_id, "Template not found")
        latest_revision = template["revisions"][-1]
        required_slots = {slot["slot_key"] for slot in latest_revision["slots"]}
        provided_slots = {item.slot_key for item in payload.scene_bindings}
        if required_slots != provided_slots:
            raise VideoAssemblyError("Assembly bindings must exactly match template slots")
        accepted_scene_ids = {item["id"] for item in scene_data["accepted_scenes"]}
        for binding in payload.scene_bindings:
            if binding.accepted_scene_id not in accepted_scene_ids:
                raise VideoAssemblyError("Accepted scene not found")
        assembly = {
            "id": self._id(),
            "template_id": payload.template_id,
            "title": payload.title,
            "scene_bindings": [item.model_dump() for item in payload.scene_bindings],
            "complete": True,
            "created_at": self._now(),
        }
        data["assemblies"].append(assembly)
        self.store.save("video_assembly", data)
        return VideoAssemblyRead.model_validate(assembly)

    def list_assemblies(self) -> list[VideoAssemblyRead]:
        return [VideoAssemblyRead.model_validate(item) for item in self._load()["assemblies"]]

    def create_render_job(self, payload: RenderJobCreate) -> RenderJobRead:
        data = self._load()
        assembly = self._find_or_raise(data["assemblies"], payload.assembly_id, "Assembly not found")
        render_id = self._id()
        artifact = f"{self.project_root}\\output\\renders\\{assembly['id']}\\{render_id}.mp4"
        render = {
            "id": render_id,
            "assembly_id": assembly["id"],
            "status": "completed",
            "artifact_path": artifact,
            "created_at": self._now(),
        }
        data["render_jobs"].append(render)
        self.store.save("video_assembly", data)
        return RenderJobRead.model_validate(render)

    def list_render_jobs(self) -> list[RenderJobRead]:
        return [RenderJobRead.model_validate(item) for item in self._load()["render_jobs"]]

    def render_history(self) -> list[RenderHistoryItem]:
        data = self._load()
        assembly_map = {item["id"]: item for item in data["assemblies"]}
        rows = []
        for render in data["render_jobs"]:
            assembly = assembly_map.get(render["assembly_id"])
            if assembly is None:
                continue
            rows.append(
                {
                    "render_job_id": render["id"],
                    "assembly_id": render["assembly_id"],
                    "template_id": assembly["template_id"],
                    "artifact_path": render["artifact_path"],
                    "status": render["status"],
                    "created_at": render["created_at"],
                }
            )
        return [RenderHistoryItem.model_validate(item) for item in rows]

    def _load(self) -> dict:
        return self.store.load("video_assembly", {"templates": [], "assemblies": [], "render_jobs": []})

    @staticmethod
    def _validate_slots(slots: list[dict]) -> None:
        keys = [item["slot_key"] for item in slots]
        if len(set(keys)) != len(keys):
            raise VideoAssemblyError("Template slots must have unique slot_key")

    @staticmethod
    def _find_or_raise(items: list[dict], item_id: str, message: str) -> dict:
        found = next((item for item in items if item["id"] == item_id), None)
        if found is None:
            raise VideoAssemblyError(message)
        return found

    @staticmethod
    def _id() -> str:
        return str(uuid4())

    @staticmethod
    def _now() -> str:
        return datetime.now(UTC).isoformat()

