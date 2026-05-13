from __future__ import annotations

import subprocess
import sys
from copy import deepcopy
from datetime import UTC, datetime
from pathlib import Path
from threading import Lock, Thread
from uuid import uuid4

from content.scripts.daily_ai_news import (
    LOCAL_TZ,
    build_run_stem,
    next_run_index,
    save_json,
)
from content.scripts.daily_ai_news.fetch import fetch_anthropic_from_sitemap, fetch_rss, fetch_theverge_listing
from content.scripts.daily_ai_news.filter import filter_by_recency
from content.scripts.daily_ai_news.normalizer import normalize_all
from content.scripts.daily_ai_news.scorer import score_articles
from content.scripts.daily_ai_news.script_generator import generate_script
from content.scripts.daily_ai_news.segmenter import split_into_segments
from content.scripts.daily_ai_news.selector import select_best
from content.scripts.daily_ai_news.sources import SOURCE_CONFIG
from scripts.pipeline_common import get_pipeline_dir, load_json, resolve_latest_run

from backend.workflow_runs.schemas import WorkflowPresetCreate, WorkflowPresetRead, WorkflowRunCreate, WorkflowRunRead
from backend.workflow_store import WorkflowStore


STEP_DEFINITIONS = [
    {
        "step_key": "step0_intake",
        "title": "Step 0: Intake",
        "default_config": {"mode": "source_run"},
        "primary_input_file": None,
    },
    {
        "step_key": "step1_video_input",
        "title": "Step 1: Build video input",
        "default_config": {},
        "primary_input_file": "selected_article",
    },
    {
        "step_key": "step2_scene_plan",
        "title": "Step 2: Build scene plan",
        "default_config": {"planner": "heuristic", "mmx_model": "MiniMax-M2.7"},
        "primary_input_file": "video_input.json",
    },
    {
        "step_key": "step3_tts",
        "title": "Step 3: Generate TTS",
        "default_config": {"voice": "Vietnamese_polished_Announcer_v3", "force": False},
        "primary_input_file": "scene_plan.json",
    },
    {
        "step_key": "step4_captions",
        "title": "Step 4: Build captions",
        "default_config": {},
        "primary_input_file": "tts_manifest.json",
    },
    {
        "step_key": "step5_visual_manifest",
        "title": "Step 5: Build visual manifest",
        "default_config": {},
        "primary_input_file": "page_plan.json",
    },
    {
        "step_key": "step6_audio_select",
        "title": "Step 6: Select audio assets",
        "default_config": {},
        "primary_input_file": "scene_plan.json",
    },
    {
        "step_key": "step7_master_timeline",
        "title": "Step 7: Build master timeline",
        "default_config": {"template_id": "DailyAiNewsDynamicV4"},
        "primary_input_file": "selected_audio_plan.json",
    },
    {
        "step_key": "step8_renderer",
        "title": "Step 8: Generate renderer",
        "default_config": {},
        "primary_input_file": "master_timeline.json",
    },
    {
        "step_key": "step9_render",
        "title": "Step 9: Render video",
        "default_config": {},
        "primary_input_file": "master_timeline.json",
    },
]

STEP_KEY_TO_INDEX = {item["step_key"]: index for index, item in enumerate(STEP_DEFINITIONS)}


class WorkflowRunError(Exception):
    pass


class WorkflowRunService:
    _RUN_LOCK = Lock()

    def __init__(self, store: WorkflowStore, project_root: Path) -> None:
        self.store = store
        self.project_root = project_root

    def list_sources(self) -> list[dict]:
        return [
            {
                "name": source["name"],
                "label": source["label"],
                "source_type": source["type"],
                "base_url": source["url"],
            }
            for source in SOURCE_CONFIG
        ]

    def create_run(self, payload: WorkflowRunCreate) -> WorkflowRunRead:
        preset = self._find_preset(payload.preset_id) if payload.preset_id else None
        mode = preset["mode"] if preset else payload.mode
        source_name = preset["source_name"] if preset else payload.source_name
        manual_article = deepcopy(preset["manual_article"]) if preset else deepcopy(payload.manual_article)
        step_configs = deepcopy(preset["step_configs"]) if preset else {}

        run = {
            "run_id": str(uuid4()),
            "date": payload.date,
            "mode": mode,
            "source_name": source_name,
            "manual_article": manual_article,
            "status": "idle",
            "current_step_key": None,
            "current_step_index": -1,
            "last_error": None,
            "started_at": self._now(),
            "ended_at": None,
            "steps": self._build_steps(step_configs=step_configs),
            "logs": [],
        }
        data = self._load_runs()
        data["runs"].append(run)
        self.store.save("workflow_runs", data)
        return WorkflowRunRead.model_validate(run)

    def list_runs(self) -> list[WorkflowRunRead]:
        return [WorkflowRunRead.model_validate(item) for item in self._load_runs()["runs"]]

    def get_run(self, run_id: str) -> WorkflowRunRead:
        return WorkflowRunRead.model_validate(self._get_run_dict(run_id))

    def update_run(self, run_id: str, patch: dict) -> WorkflowRunRead:
        data = self._load_runs()
        run = self._find_run(data, run_id)
        if run["status"] == "running":
            raise WorkflowRunError("Cannot update run while a step is running")
        for field in ("mode", "source_name", "manual_article"):
            if field in patch and patch[field] is not None:
                run[field] = patch[field]
        self._invalidate_from(run, 0)
        self.store.save("workflow_runs", data)
        return WorkflowRunRead.model_validate(run)

    def update_step_config(self, run_id: str, step_key: str, config: dict) -> WorkflowRunRead:
        data = self._load_runs()
        run = self._find_run(data, run_id)
        step = self._find_step(run, step_key)
        step["config"] = config
        self._invalidate_from(run, STEP_KEY_TO_INDEX[step_key])
        self.store.save("workflow_runs", data)
        return WorkflowRunRead.model_validate(run)

    def update_step_input(self, run_id: str, step_key: str, input_snapshot: dict) -> WorkflowRunRead:
        data = self._load_runs()
        run = self._find_run(data, run_id)
        step = self._find_step(run, step_key)
        step["input_snapshot"] = input_snapshot
        self._invalidate_from(run, STEP_KEY_TO_INDEX[step_key])
        self.store.save("workflow_runs", data)
        return WorkflowRunRead.model_validate(run)

    def reset_step(self, run_id: str, step_key: str) -> WorkflowRunRead:
        data = self._load_runs()
        run = self._find_run(data, run_id)
        self._invalidate_from(run, STEP_KEY_TO_INDEX[step_key])
        self.store.save("workflow_runs", data)
        return WorkflowRunRead.model_validate(run)

    def run_step(self, run_id: str, step_key: str) -> WorkflowRunRead:
        data = self._load_runs()
        run = self._find_run(data, run_id)
        if run["status"] == "running":
            raise WorkflowRunError("Another step is already running")
        step_index = STEP_KEY_TO_INDEX[step_key]
        if step_index > 0:
            previous_step = run["steps"][step_index - 1]
            if previous_step["status"] != "completed":
                raise WorkflowRunError("Previous step must complete before running this step")
        run["status"] = "running"
        run["current_step_key"] = step_key
        run["current_step_index"] = step_index
        run["last_error"] = None
        step = run["steps"][step_index]
        step["status"] = "running"
        step["started_at"] = self._now()
        step["ended_at"] = None
        step["last_error"] = None
        run["logs"].append(f"[{self._now()}] start {step['title']}")
        self.store.save("workflow_runs", data)
        Thread(target=self._run_step_worker, args=(run_id, step_key), daemon=True).start()
        return WorkflowRunRead.model_validate(run)

    def create_preset(self, payload: WorkflowPresetCreate) -> WorkflowPresetRead:
        data = self._load_presets()
        preset = {
            "id": str(uuid4()),
            "name": payload.name,
            "mode": payload.mode,
            "source_name": payload.source_name,
            "manual_article": payload.manual_article,
            "step_configs": payload.step_configs,
            "created_at": self._now(),
        }
        data["presets"].append(preset)
        self.store.save("workflow_presets", data)
        return WorkflowPresetRead.model_validate(preset)

    def list_presets(self) -> list[WorkflowPresetRead]:
        return [WorkflowPresetRead.model_validate(item) for item in self._load_presets()["presets"]]

    def _run_step_worker(self, run_id: str, step_key: str) -> None:
        with self._RUN_LOCK:
            try:
                output_snapshot = self._execute_step(run_id, step_key)
                data = self._load_runs()
                run = self._find_run(data, run_id)
                step = self._find_step(run, step_key)
                step["status"] = "completed"
                step["invalidated"] = False
                step["output_snapshot"] = output_snapshot
                step["ended_at"] = self._now()
                run["status"] = "idle"
                run["logs"].append(f"[{self._now()}] done {step['title']}")
                if STEP_KEY_TO_INDEX[step_key] == len(run["steps"]) - 1:
                    run["status"] = "completed"
                    run["ended_at"] = self._now()
                self.store.save("workflow_runs", data)
            except Exception as exc:
                data = self._load_runs()
                run = self._find_run(data, run_id)
                step = self._find_step(run, step_key)
                step["status"] = "failed"
                step["last_error"] = str(exc)
                step["ended_at"] = self._now()
                run["status"] = "idle"
                run["last_error"] = str(exc)
                run["logs"].append(f"[{self._now()}] failed {step['title']}: {exc}")
                self.store.save("workflow_runs", data)

    def _execute_step(self, run_id: str, step_key: str) -> dict:
        if step_key == "step0_intake":
            return self._execute_step0(run_id)
        return self._execute_script_step(run_id, step_key)

    def _execute_step0(self, run_id: str) -> dict:
        run = self._get_run_dict(run_id)
        if run["mode"] == "manual_article_seed":
            return self._execute_step0_manual(run)
        return self._execute_step0_source(run)

    def _execute_step0_source(self, run: dict) -> dict:
        source_name = run.get("source_name")
        if not source_name:
            raise WorkflowRunError("Step 0 source_run requires source_name")
        source = next((item for item in SOURCE_CONFIG if item["name"] == source_name), None)
        if source is None:
            raise WorkflowRunError("Unknown source_name")

        raw_articles = self._fetch_source_articles(source)
        normalized = normalize_all(raw_articles)
        if not normalized:
            raise WorkflowRunError("No normalized articles returned from selected source")
        filtered = filter_by_recency(normalized, hours=48) or normalized
        scored = score_articles(filtered, recent_history=self._load_used_articles())
        best = select_best(scored, excluded_urls=self._load_used_urls())
        script = generate_script(best, target_duration_min=2.0)
        segments = split_into_segments(script)
        return self._write_intake_bundle(run["date"], best, raw_articles, script, segments)

    def _execute_step0_manual(self, run: dict) -> dict:
        article = deepcopy(run.get("manual_article") or {})
        for key in ("title", "url", "source", "summary", "content"):
            if not str(article.get(key, "")).strip():
                raise WorkflowRunError(f"Manual article missing required field: {key}")
        article.setdefault("publishedAt", datetime.now(LOCAL_TZ).isoformat())
        article.setdefault("score", 100)
        script = generate_script(article, target_duration_min=2.0)
        segments = split_into_segments(script)
        raw_articles = [{"source": article["source"], "raw": article}]
        return self._write_intake_bundle(run["date"], article, raw_articles, script, segments)

    def _write_intake_bundle(self, run_date: str, article: dict, raw_articles: list[dict], script: str, segments: list[dict]) -> dict:
        now = datetime.now(LOCAL_TZ)
        run_time = now.strftime("%H%M%S")
        day_dir = self.project_root / "content" / "scripts" / "daily-ai-news" / run_date
        day_dir.mkdir(parents=True, exist_ok=True)
        run_index = next_run_index(day_dir)
        run_stem = build_run_stem(run_index, run_time, article)
        raw_path = day_dir / f"{run_stem}__raw-news.json"
        selected_path = day_dir / f"{run_stem}__selected-article.json"
        script_path = day_dir / f"{run_stem}__script.md"
        segments_path = day_dir / f"{run_stem}__segments.json"

        save_json(raw_path, {"date": run_date, "sources": [article.get("source")], "articles": raw_articles})
        save_json(selected_path, article)
        script_path.write_text(script, encoding="utf-8")
        save_json(
            segments_path,
            {
                "date": run_date,
                "article_title": article["title"],
                "article_url": article["url"],
                "source": article["source"],
                "script_word_count": len(script.split()),
                "target_duration_min": 2.0,
                "segments": segments,
            },
        )
        self._append_used_url(article, run_date)
        self._write_latest_pointer(day_dir, run_stem, article, script_path, segments_path, raw_path, selected_path)
        return {
            "run_stem": run_stem,
            "selected_article": article,
            "selected_article_path": str(selected_path.relative_to(self.project_root)),
            "segments_path": str(segments_path.relative_to(self.project_root)),
            "raw_news_path": str(raw_path.relative_to(self.project_root)),
            "latest_run_path": str((day_dir / "latest-run.json").relative_to(self.project_root)),
        }

    def _execute_script_step(self, run_id: str, step_key: str) -> dict:
        run = self._get_run_dict(run_id)
        bundle = resolve_latest_run(self.project_root, run["date"])
        pipeline_dir = get_pipeline_dir(self.project_root, run["date"], bundle["runStem"])
        step = self._find_step(run, step_key)
        self._materialize_step_input(step, bundle, pipeline_dir)

        config = step["config"]
        python = sys.executable
        command = self._step_command(step_key, run["date"], config)
        result = subprocess.run(command, cwd=self.project_root, capture_output=True, text=True)
        if result.returncode != 0:
            raise WorkflowRunError(result.stderr.strip() or result.stdout.strip() or f"{step_key} failed")
        return self._collect_output_snapshot(step_key, bundle, pipeline_dir)

    def _materialize_step_input(self, step: dict, bundle: dict, pipeline_dir: Path) -> None:
        payload = step.get("input_snapshot") or {}
        if not payload:
            return
        target = next(item["primary_input_file"] for item in STEP_DEFINITIONS if item["step_key"] == step["step_key"])
        if target == "selected_article":
            save_json(bundle["selectedArticlePath"], payload)
        elif target is not None:
            save_json(pipeline_dir / target, payload)

    def _step_command(self, step_key: str, run_date: str, config: dict) -> list[str]:
        python = sys.executable
        command_map = {
            "step1_video_input": [python, "scripts/01_build_video_input.py", "--date", run_date],
            "step2_scene_plan": [
                python,
                "scripts/02_build_scene_plan.py",
                "--date",
                run_date,
                "--planner",
                str(config.get("planner", "heuristic")),
                "--mmx-model",
                str(config.get("mmx_model", "MiniMax-M2.7")),
            ],
            "step3_tts": [
                python,
                "scripts/03_generate_tts.py",
                "--date",
                run_date,
                "--voice",
                str(config.get("voice", "Vietnamese_polished_Announcer_v3")),
            ],
            "step4_captions": [python, "scripts/04_build_caption_timeline.py", "--date", run_date],
            "step5_visual_manifest": [python, "scripts/05_build_visual_manifest.py", "--date", run_date],
            "step6_audio_select": [python, "scripts/06_select_audio_assets.py", "--date", run_date],
            "step7_master_timeline": [
                python,
                "scripts/07_build_master_timeline.py",
                "--date",
                run_date,
                "--template-id",
                str(config.get("template_id", "DailyAiNewsDynamicV4")),
            ],
            "step8_renderer": [python, "scripts/08_generate_remotion_renderer.py", "--date", run_date],
            "step9_render": [python, "scripts/09_render_video.py", "--date", run_date],
        }
        command = command_map[step_key]
        if step_key == "step3_tts" and config.get("force"):
            command.append("--force")
        return command

    def _collect_output_snapshot(self, step_key: str, bundle: dict, pipeline_dir: Path) -> dict:
        if step_key == "step1_video_input":
            return load_json(pipeline_dir / "video_input.json")
        if step_key == "step2_scene_plan":
            payload = load_json(pipeline_dir / "scene_plan.json")
            return {
                "planner": payload.get("planner", {}),
                "scene_count": len(payload.get("scenes", [])),
                "path": str((pipeline_dir / "scene_plan.json").relative_to(self.project_root)),
            }
        if step_key == "step3_tts":
            payload = load_json(pipeline_dir / "tts_manifest.json")
            return {
                "scene_count": len(payload.get("scenes", [])),
                "voice": payload.get("voice"),
                "path": str((pipeline_dir / "tts_manifest.json").relative_to(self.project_root)),
            }
        if step_key == "step4_captions":
            payload = load_json(pipeline_dir / "captions" / "caption_timeline.json")
            return {
                "scene_count": len(payload.get("scenes", [])),
                "path": str((pipeline_dir / "captions" / "caption_timeline.json").relative_to(self.project_root)),
            }
        if step_key == "step5_visual_manifest":
            payload = load_json(pipeline_dir / "visual_manifest.json")
            return {
                "page_count": len(payload.get("pages", [])),
                "path": str((pipeline_dir / "visual_manifest.json").relative_to(self.project_root)),
            }
        if step_key == "step6_audio_select":
            payload = load_json(pipeline_dir / "selected_audio_plan.json")
            return {
                "scene_count": len(payload.get("sceneSelections", [])),
                "path": str((pipeline_dir / "selected_audio_plan.json").relative_to(self.project_root)),
            }
        if step_key == "step7_master_timeline":
            payload = load_json(pipeline_dir / "master_timeline.json")
            return {
                "title": payload.get("title"),
                "scene_count": len(payload.get("scenes", [])),
                "path": str((pipeline_dir / "master_timeline.json").relative_to(self.project_root)),
            }
        if step_key == "step8_renderer":
            renderer_path = pipeline_dir / "DailyAiNews.tsx"
            return {"path": str(renderer_path.relative_to(self.project_root)), "exists": renderer_path.exists()}
        if step_key == "step9_render":
            final_path = pipeline_dir / "final.mp4"
            payload = {"path": str(final_path.relative_to(self.project_root)), "exists": final_path.exists()}
            if not final_path.exists():
                videos = sorted(pipeline_dir.glob("*.mp4"))
                if videos:
                    payload["path"] = str(videos[-1].relative_to(self.project_root))
                    payload["exists"] = True
            return payload
        raise WorkflowRunError("Unsupported step_key")

    def _fetch_source_articles(self, source: dict) -> list[dict]:
        source_type = source["type"]
        fetch_url = source.get("fetch_url", source["url"])
        if source_type == "rss":
            return fetch_rss(fetch_url, source["name"])
        if source_type == "html-listing":
            return fetch_theverge_listing(fetch_url, source["name"])
        if source_type == "sitemap-news":
            return fetch_anthropic_from_sitemap(fetch_url, source["name"])
        raise WorkflowRunError(f"Unsupported source type: {source_type}")

    def _build_steps(self, *, step_configs: dict[str, dict]) -> list[dict]:
        steps = []
        for index, definition in enumerate(STEP_DEFINITIONS):
            config = deepcopy(step_configs.get(definition["step_key"], definition["default_config"]))
            steps.append(
                {
                    "step_key": definition["step_key"],
                    "step_index": index,
                    "title": definition["title"],
                    "status": "idle",
                    "config": config,
                    "input_snapshot": {},
                    "output_snapshot": {},
                    "invalidated": False,
                    "last_error": None,
                    "started_at": None,
                    "ended_at": None,
                }
            )
        return steps

    def _invalidate_from(self, run: dict, start_index: int) -> None:
        run["status"] = "idle"
        run["current_step_key"] = None
        run["current_step_index"] = -1
        run["last_error"] = None
        for index in range(start_index, len(run["steps"])):
            step = run["steps"][index]
            step["status"] = "idle"
            step["invalidated"] = index > start_index or bool(step["output_snapshot"])
            step["output_snapshot"] = {}
            step["last_error"] = None
            step["started_at"] = None
            step["ended_at"] = None

    def _get_run_dict(self, run_id: str) -> dict:
        data = self._load_runs()
        return self._find_run(data, run_id)

    def _find_preset(self, preset_id: str) -> dict:
        presets = self._load_presets()["presets"]
        preset = next((item for item in presets if item["id"] == preset_id), None)
        if preset is None:
            raise WorkflowRunError("Preset not found")
        return preset

    @staticmethod
    def _find_run(data: dict, run_id: str) -> dict:
        run = next((item for item in data["runs"] if item["run_id"] == run_id), None)
        if run is None:
            raise WorkflowRunError("Workflow run not found")
        return run

    @staticmethod
    def _find_step(run: dict, step_key: str) -> dict:
        step = next((item for item in run["steps"] if item["step_key"] == step_key), None)
        if step is None:
            raise WorkflowRunError("Workflow step not found")
        return step

    def _load_runs(self) -> dict:
        return self.store.load("workflow_runs", {"runs": []})

    def _load_presets(self) -> dict:
        return self.store.load("workflow_presets", {"presets": []})

    @staticmethod
    def _now() -> str:
        return datetime.now(UTC).isoformat()

    def _used_urls_path(self) -> Path:
        return self.project_root / "content" / "scripts" / "daily-ai-news" / "used-article-urls.json"

    def _load_used_urls(self) -> set[str]:
        used_urls_path = self._used_urls_path()
        used: set[str] = set()
        if used_urls_path.exists():
            try:
                data = load_json(used_urls_path)
                for item in data:
                    if isinstance(item, dict) and item.get("url"):
                        used.add(item["url"])
            except Exception:
                pass
        for selected_path in (self.project_root / "content" / "scripts" / "daily-ai-news").glob("**/*selected-article.json"):
            try:
                data = load_json(selected_path)
                if data.get("url"):
                    used.add(data["url"])
            except Exception:
                continue
        return used

    def _load_used_articles(self, max_age_days: int = 7, max_items: int = 20) -> list[dict]:
        cutoff = datetime.now(LOCAL_TZ).timestamp() - max_age_days * 86400
        candidates: list[tuple[float, dict]] = []
        for selected_path in (self.project_root / "content" / "scripts" / "daily-ai-news").glob("**/*selected-article.json"):
            try:
                data = load_json(selected_path)
                selected_ts = selected_path.stat().st_mtime
                if selected_ts >= cutoff and isinstance(data, dict) and data.get("url"):
                    candidates.append((selected_ts, data))
            except Exception:
                continue
        candidates.sort(key=lambda item: item[0], reverse=True)
        seen: set[str] = set()
        result: list[dict] = []
        for _, article in candidates:
            url = article.get("url", "")
            if not url or url in seen:
                continue
            seen.add(url)
            result.append(article)
            if len(result) >= max_items:
                break
        return result

    def _append_used_url(self, article: dict, run_date: str) -> None:
        used_urls_path = self._used_urls_path()
        used_urls_path.parent.mkdir(parents=True, exist_ok=True)
        items = []
        if used_urls_path.exists():
            try:
                items = load_json(used_urls_path)
                if not isinstance(items, list):
                    items = []
            except Exception:
                items = []
        url = article.get("url", "")
        if url and not any(isinstance(item, dict) and item.get("url") == url for item in items):
            items.append(
                {
                    "runDate": run_date,
                    "selectedAt": datetime.now(LOCAL_TZ).isoformat(),
                    "url": url,
                    "title": article.get("title", ""),
                    "source": article.get("source", ""),
                    "score": article.get("score"),
                }
            )
            save_json(used_urls_path, items)

    def _write_latest_pointer(
        self,
        day_dir: Path,
        run_stem: str,
        article: dict,
        script_path: Path,
        segments_path: Path,
        raw_path: Path,
        selected_path: Path,
    ) -> None:
        save_json(
            day_dir / "latest-run.json",
            {
                "runStem": run_stem,
                "selectedAt": datetime.now(LOCAL_TZ).isoformat(),
                "article": {
                    "title": article.get("title", ""),
                    "url": article.get("url", ""),
                    "source": article.get("source", ""),
                    "score": article.get("score"),
                },
                "files": {
                    "rawNews": raw_path.name,
                    "selectedArticle": selected_path.name,
                    "script": script_path.name,
                    "segments": segments_path.name,
                },
            },
        )
