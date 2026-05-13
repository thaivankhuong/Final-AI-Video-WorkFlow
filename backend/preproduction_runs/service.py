from __future__ import annotations

import json
from pathlib import Path


class PreproductionRunNotFoundError(Exception):
    """Raised when a preproduction run directory does not exist."""


class PreproductionRunService:
    def __init__(self, project_root: Path) -> None:
        self.project_root = project_root

    def list_runs(self) -> list[dict]:
        runs_root = self.project_root / "output" / "daily-ai-news"
        if not runs_root.exists():
            return []

        runs: list[dict] = []
        for date_dir in sorted((path for path in runs_root.iterdir() if path.is_dir()), reverse=True):
            for run_dir in sorted((path for path in date_dir.iterdir() if path.is_dir()), reverse=True):
                runs.append(self._build_run_payload(date_dir.name, run_dir))
        return runs

    def get_run(self, date: str, run_stem: str) -> dict:
        run_dir = self.project_root / "output" / "daily-ai-news" / date / run_stem
        if not run_dir.exists():
            raise PreproductionRunNotFoundError(run_stem)
        return self._build_run_payload(date, run_dir)

    def _build_run_payload(self, date: str, run_dir: Path) -> dict:
        scene_plan = self._load_json(run_dir / "scene_plan.json")
        video_input = self._load_json(run_dir / "video_input.json")
        metadata = self._load_json(run_dir / "metadata.json")
        artifacts = {
            "video_input": str(run_dir / "video_input.json"),
            "scene_plan": str(run_dir / "scene_plan.json"),
            "tts_manifest": str(run_dir / "tts_manifest.json"),
            "caption_timeline": str(run_dir / "captions" / "caption_timeline.json"),
            "visual_manifest": str(run_dir / "visual_manifest.json"),
            "selected_audio_plan": str(run_dir / "selected_audio_plan.json"),
            "master_timeline": str(run_dir / "master_timeline.json"),
        }
        final_video = self._find_final_video(run_dir)
        if final_video is not None:
            artifacts["final_video"] = str(final_video)
        planner = scene_plan.get("planner", {}) if isinstance(scene_plan, dict) else {}
        scenes = scene_plan.get("scenes", []) if isinstance(scene_plan, dict) else []
        planner_warnings = [
            warning for warning in planner.get("warnings", []) if isinstance(warning, str)
        ] if isinstance(planner, dict) else []
        return {
            "date": date,
            "run_stem": run_dir.name,
            "scene_count": len(scenes),
            "planner_type": planner.get("type"),
            "template_id": metadata.get("templateId") if isinstance(metadata, dict) else None,
            "has_final_video": final_video is not None,
            "run_dir": str(run_dir),
            "artifacts": artifacts,
            "planner": planner if isinstance(planner, dict) else {},
            "article": self._build_article_payload(scene_plan, video_input),
            "planner_warning_count": len(planner_warnings),
            "planner_warnings": planner_warnings,
            "scene_outline": self._build_scene_outline(scenes),
        }

    def _build_article_payload(self, scene_plan: dict, video_input: dict) -> dict:
        scene_plan_article = scene_plan.get("article", {}) if isinstance(scene_plan, dict) else {}
        video_input_article = video_input.get("article", {}) if isinstance(video_input, dict) else {}
        article = scene_plan_article if isinstance(scene_plan_article, dict) and scene_plan_article else video_input_article
        if not isinstance(article, dict):
            article = {}
        return {
            "title": article.get("title"),
            "source": article.get("source"),
            "published_at": article.get("publishedAt"),
            "url": article.get("url"),
            "summary": article.get("summary"),
        }

    def _build_scene_outline(self, scenes: object) -> list[dict]:
        if not isinstance(scenes, list):
            return []

        outline: list[dict] = []
        for scene in scenes:
            if not isinstance(scene, dict):
                continue
            duration = scene.get("duration", {})
            headline = scene.get("screenText")
            outline.append(
                {
                    "scene_id": str(scene.get("sceneId", "")),
                    "scene_index": scene.get("sceneIndex"),
                    "scene_type": scene.get("sceneType"),
                    "headline": headline if isinstance(headline, str) else None,
                    "spoken_text": scene.get("spokenText") if isinstance(scene.get("spokenText"), str) else None,
                    "estimated_duration_ms": duration.get("estimatedDurationMs") if isinstance(duration, dict) else None,
                }
            )
        return outline

    def _load_json(self, path: Path) -> dict:
        if not path.exists():
            return {}
        return json.loads(path.read_text(encoding="utf-8"))

    def _find_final_video(self, run_dir: Path) -> Path | None:
        candidates = sorted(run_dir.glob("*.mp4"))
        return candidates[-1] if candidates else None
