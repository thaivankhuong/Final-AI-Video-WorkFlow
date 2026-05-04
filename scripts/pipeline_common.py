#!/usr/bin/env python3
import json
import re
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parents[1]


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding='utf-8'))


def save_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')


def resolve_latest_run(project_root: Path, date: str) -> dict[str, Any]:
    day_dir = project_root / 'content' / 'scripts' / 'daily-ai-news' / date
    latest_path = day_dir / 'latest-run.json'
    latest = load_json(latest_path)
    run_stem = latest['runStem']
    files = latest['files']
    return {
        'date': date,
        'dayDir': day_dir,
        'latestPath': latest_path,
        'latest': latest,
        'runStem': run_stem,
        'selectedArticlePath': day_dir / files['selectedArticle'],
        'segmentsPath': day_dir / files['segments'],
        'scriptPath': day_dir / files['script'],
        'rawNewsPath': day_dir / files['rawNews'],
    }


def get_pipeline_dir(project_root: Path, date: str, run_stem: str) -> Path:
    return project_root / 'output' / 'pipeline' / 'daily-ai-news' / date / run_stem


def get_video_output_dir(project_root: Path, date: str, run_stem: str) -> Path:
    return project_root / 'output' / 'videos' / 'daily-ai-news' / date / run_stem


def ffprobe_duration_ms(audio_path: Path) -> int:
    result = subprocess.run([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(audio_path)
    ], capture_output=True, text=True, check=True)
    seconds = float(result.stdout.strip())
    return int(round(seconds * 1000))


def to_windows_path(path: Path) -> str:
    result = subprocess.run(['wslpath', '-w', str(path)], capture_output=True, text=True, check=True)
    return result.stdout.strip()


def now_iso() -> str:
    return datetime.now().astimezone().isoformat()


def strip_code_fences(text: str) -> str:
    stripped = text.strip()
    if stripped.startswith('```'):
        lines = stripped.splitlines()
        if lines and lines[0].startswith('```'):
            lines = lines[1:]
        if lines and lines[-1].strip() == '```':
            lines = lines[:-1]
        stripped = '\n'.join(lines).strip()
    return stripped


def parse_mmx_json_output(raw: str) -> Any:
    data = json.loads(raw)
    contents = data.get('content', [])
    text_parts = [item.get('text', '') for item in contents if item.get('type') == 'text']
    combined = '\n'.join(text_parts).strip()
    if not combined:
        raise ValueError('MMX response did not contain text content')
    return json.loads(strip_code_fences(combined))
