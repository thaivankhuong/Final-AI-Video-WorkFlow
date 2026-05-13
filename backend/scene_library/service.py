from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from backend.scene_library.schemas import (
    AcceptedSceneRead,
    SceneDecisionCreate,
    SceneDraftCreate,
    SceneDraftRead,
    ScenePreviewCreate,
    SceneRevisionCreate,
)
from backend.workflow_store import WorkflowStore


class SceneLibraryError(Exception):
    pass


class SceneLibraryService:
    def __init__(self, store: WorkflowStore) -> None:
        self.store = store

    def create_scene_draft(self, payload: SceneDraftCreate) -> SceneDraftRead:
        data = self._load_data()
        now = self._now()
        revision_id = self._id()
        draft = {
            "id": self._id(),
            "article_id": payload.article_id,
            "script_draft_id": payload.script_draft_id,
            "script_revision_id": payload.script_revision_id,
            "image_asset_ids": payload.image_asset_ids,
            "music_asset_id": payload.music_asset_id,
            "status": "draft",
            "created_at": now,
            "revisions": [
                {
                    "id": revision_id,
                    "version": 1,
                    "html": payload.html,
                    "render_spec": payload.render_spec,
                    "created_at": now,
                }
            ],
            "previews": [],
        }
        data["scene_drafts"].append(draft)
        self.store.save("scene_library", data)
        return SceneDraftRead.model_validate(draft)

    def add_scene_revision(self, draft_id: str, payload: SceneRevisionCreate) -> SceneDraftRead:
        data = self._load_data()
        draft = self._find_or_raise(data["scene_drafts"], draft_id, "Scene draft not found")
        draft["revisions"].append(
            {
                "id": self._id(),
                "version": len(draft["revisions"]) + 1,
                "html": payload.html,
                "render_spec": payload.render_spec,
                "created_at": self._now(),
            }
        )
        draft["status"] = "draft"
        self.store.save("scene_library", data)
        return SceneDraftRead.model_validate(draft)

    def create_preview(self, draft_id: str, payload: ScenePreviewCreate) -> SceneDraftRead:
        data = self._load_data()
        draft = self._find_or_raise(data["scene_drafts"], draft_id, "Scene draft not found")
        self._ensure_revision_exists(draft, payload.revision_id)
        draft["previews"].append(
            {
                "id": self._id(),
                "revision_id": payload.revision_id,
                "status": payload.status,
                "artifact_path": payload.artifact_path,
                "error": payload.error,
                "created_at": self._now(),
            }
        )
        draft["status"] = "preview_failed" if payload.status == "failed" else "preview_ready"
        self.store.save("scene_library", data)
        return SceneDraftRead.model_validate(draft)

    def decide(self, draft_id: str, payload: SceneDecisionCreate) -> SceneDraftRead:
        data = self._load_data()
        draft = self._find_or_raise(data["scene_drafts"], draft_id, "Scene draft not found")
        self._ensure_revision_exists(draft, payload.revision_id)
        if payload.action == "reject":
            draft["status"] = "rejected"
        else:
            draft["status"] = "accepted"
            data["accepted_scenes"].append(
                {
                    "id": self._id(),
                    "scene_draft_id": draft["id"],
                    "revision_id": payload.revision_id,
                    "article_id": draft["article_id"],
                    "script_draft_id": draft["script_draft_id"],
                    "tags": [f"article:{draft['article_id']}", f"script:{draft['script_draft_id']}"],
                    "approved_at": self._now(),
                }
            )
        self.store.save("scene_library", data)
        return SceneDraftRead.model_validate(draft)

    def list_scene_drafts(self) -> list[SceneDraftRead]:
        return [SceneDraftRead.model_validate(item) for item in self._load_data()["scene_drafts"]]

    def list_accepted_scenes(self, query: str | None) -> list[AcceptedSceneRead]:
        items = self._load_data()["accepted_scenes"]
        if query:
            lowered = query.lower()
            items = [item for item in items if lowered in item["scene_draft_id"].lower() or any(lowered in tag.lower() for tag in item["tags"])]
        return [AcceptedSceneRead.model_validate(item) for item in items]

    def _load_data(self) -> dict:
        return self.store.load("scene_library", {"scene_drafts": [], "accepted_scenes": []})

    @staticmethod
    def _ensure_revision_exists(draft: dict, revision_id: str) -> None:
        if not any(item["id"] == revision_id for item in draft["revisions"]):
            raise SceneLibraryError("Scene revision not found")

    @staticmethod
    def _find_or_raise(items: list[dict], item_id: str, message: str) -> dict:
        found = next((item for item in items if item["id"] == item_id), None)
        if found is None:
            raise SceneLibraryError(message)
        return found

    @staticmethod
    def _id() -> str:
        return str(uuid4())

    @staticmethod
    def _now() -> str:
        return datetime.now(UTC).isoformat()

