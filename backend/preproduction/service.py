from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy.orm import Session

from backend.articles.service import ArticleService, ArticleNotFoundError
from backend.preproduction.schemas import (
    AssetCreate,
    AssetRead,
    AssetType,
    PreproductionOperatorFlowRead,
    ScriptDraftCreate,
    ScriptDraftRead,
    ScriptRevisionCreate,
    TtsRenderCreate,
    TtsRenderRead,
)
from backend.summary_reviews.service import SummaryReviewService
from backend.workflow_store import WorkflowStore


class PreproductionWorkflowError(Exception):
    pass


class PreproductionService:
    def __init__(self, store: WorkflowStore, session: Session, project_root: str) -> None:
        self.store = store
        self.session = session
        self.project_root = project_root

    def create_script_draft(self, payload: ScriptDraftCreate) -> ScriptDraftRead:
        article = self._require_approved_article(payload.article_id)
        data = self._load_scripts()
        now = self._now()
        draft = {
            "id": self._id(),
            "article_id": article.id,
            "title": payload.title,
            "created_at": now,
            "revisions": [
                {
                    "id": self._id(),
                    "version": 1,
                    "content": payload.content,
                    "created_at": now,
                }
            ],
        }
        data["drafts"].append(draft)
        self.store.save("scripts", data)
        return ScriptDraftRead.model_validate(draft)

    def list_script_drafts(self) -> list[ScriptDraftRead]:
        return [ScriptDraftRead.model_validate(item) for item in self._load_scripts()["drafts"]]

    def add_script_revision(self, draft_id: str, payload: ScriptRevisionCreate) -> ScriptDraftRead:
        data = self._load_scripts()
        draft = self._find_or_raise(data["drafts"], draft_id, "Script draft not found")
        revision = {
            "id": self._id(),
            "version": len(draft["revisions"]) + 1,
            "content": payload.content,
            "created_at": self._now(),
        }
        draft["revisions"].append(revision)
        self.store.save("scripts", data)
        return ScriptDraftRead.model_validate(draft)

    def create_tts_render(self, payload: TtsRenderCreate) -> TtsRenderRead:
        scripts = self._load_scripts()
        draft = self._find_or_raise(scripts["drafts"], payload.script_draft_id, "Script draft not found")
        revision = next((item for item in draft["revisions"] if item["id"] == payload.script_revision_id), None)
        if revision is None:
            raise PreproductionWorkflowError("Script revision not found")

        data = self._load_tts()
        render_id = self._id()
        artifact_path = (
            f"{self.project_root}\\output\\tts\\{draft['article_id']}\\{draft['id']}\\"
            f"{payload.script_revision_id}\\{render_id}.mp3"
        )
        render = {
            "id": render_id,
            "script_draft_id": payload.script_draft_id,
            "script_revision_id": payload.script_revision_id,
            "voice_profile": payload.voice_profile,
            "status": "completed",
            "artifact_path": artifact_path,
            "error": None,
            "created_at": self._now(),
        }
        data["renders"].append(render)
        self.store.save("tts_renders", data)
        return TtsRenderRead.model_validate(render)

    def list_tts_renders(self) -> list[TtsRenderRead]:
        return [TtsRenderRead.model_validate(item) for item in self._load_tts()["renders"]]

    def create_asset(self, asset_type: AssetType, payload: AssetCreate) -> AssetRead:
        data = self._load_assets()
        asset = {
            "id": self._id(),
            "asset_type": asset_type,
            "name": payload.name,
            "source": payload.source,
            "preview_path": payload.preview_path,
            "tags": payload.tags,
            "selected": False,
            "created_at": self._now(),
        }
        data["assets"].append(asset)
        self.store.save("assets", data)
        return AssetRead.model_validate(asset)

    def list_assets(self, asset_type: AssetType, tag: str | None) -> list[AssetRead]:
        assets = [item for item in self._load_assets()["assets"] if item["asset_type"] == asset_type]
        if tag:
            assets = [item for item in assets if tag in item.get("tags", [])]
        return [AssetRead.model_validate(item) for item in assets]

    def update_asset_selection(self, asset_id: str, selected: bool) -> AssetRead:
        data = self._load_assets()
        asset = self._find_or_raise(data["assets"], asset_id, "Asset not found")
        asset["selected"] = selected
        self.store.save("assets", data)
        return AssetRead.model_validate(asset)

    def get_operator_flow(self, article_id: str) -> PreproductionOperatorFlowRead:
        approved = self._is_article_approved(article_id)
        drafts = [item for item in self._load_scripts()["drafts"] if item["article_id"] == article_id]
        tts = [item for item in self._load_tts()["renders"] if any(d["id"] == item["script_draft_id"] for d in drafts)]
        tts.sort(key=lambda item: item["created_at"], reverse=True)
        assets = self._load_assets()["assets"]
        selected_images = [item for item in assets if item["asset_type"] == "image" and item["selected"]]
        selected_music = [item for item in assets if item["asset_type"] == "music" and item["selected"]]
        ready = approved and bool(drafts) and bool(tts) and bool(selected_images) and bool(selected_music)
        return PreproductionOperatorFlowRead.model_validate(
            {
                "article_id": article_id,
                "approved_for_preproduction": approved,
                "script_drafts": drafts,
                "latest_tts": tts[0] if tts else None,
                "selected_images": selected_images,
                "selected_music": selected_music,
                "ready_for_scene_generation": ready,
            }
        )

    def _is_article_approved(self, article_id: str) -> bool:
        latest_review = SummaryReviewService(self.session).get_latest_review(article_id)
        return latest_review is not None and latest_review.status == "approved"

    def _require_approved_article(self, article_id: str):
        try:
            article = ArticleService(self.session).get_article(article_id)
        except ArticleNotFoundError as exc:
            raise PreproductionWorkflowError("Article not found") from exc
        if not self._is_article_approved(article_id):
            raise PreproductionWorkflowError("Article summary must be approved before script drafting")
        return article

    def _load_scripts(self) -> dict:
        return self.store.load("scripts", {"drafts": []})

    def _load_tts(self) -> dict:
        return self.store.load("tts_renders", {"renders": []})

    def _load_assets(self) -> dict:
        return self.store.load("assets", {"assets": []})

    @staticmethod
    def _find_or_raise(items: list[dict], item_id: str, message: str) -> dict:
        found = next((item for item in items if item["id"] == item_id), None)
        if found is None:
            raise PreproductionWorkflowError(message)
        return found

    @staticmethod
    def _id() -> str:
        return str(uuid4())

    @staticmethod
    def _now() -> str:
        return datetime.now(UTC).isoformat()

