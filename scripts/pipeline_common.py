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


def get_run_output_dir(project_root: Path, date: str, run_stem: str) -> Path:
    """Unified output directory for a single run: output/daily-ai-news/{date}/{runStem}/"""
    return project_root / 'output' / 'daily-ai-news' / date / run_stem


def get_pipeline_dir(project_root: Path, date: str, run_stem: str) -> Path:
    """Legacy alias: returns unified run dir (all artifacts now live together)."""
    return get_run_output_dir(project_root, date, run_stem)


def get_video_output_dir(project_root: Path, date: str, run_stem: str) -> Path:
    """Legacy alias: returns unified run dir (final.mp4 also lives here)."""
    return get_run_output_dir(project_root, date, run_stem)


def ffprobe_duration_ms(audio_path: Path) -> int:
    result = subprocess.run([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(audio_path)
    ], capture_output=True, text=True, check=True)
    seconds = float(result.stdout.strip())
    return int(round(seconds * 1000))


def to_windows_path(path: Path) -> str:
    path_str = str(path)

    # Already a native Windows path such as C:\foo or G:\bar.
    if re.match(r'^[A-Za-z]:[\\/]', path_str):
        return str(Path(path_str))

    # Common WSL mount path such as /mnt/c/foo/bar -> C:\foo\bar
    match = re.match(r'^/mnt/([A-Za-z])/(.*)$', path_str)
    if match:
        drive = match.group(1).upper()
        remainder = match.group(2).replace('/', '\\')
        return f'{drive}:\\{remainder}'

    # Fallback for true WSL paths when wslpath is available.
    result = subprocess.run(['wslpath', '-w', path_str], capture_output=True, text=True, check=True)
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


def run_codex_text_prompt(prompt: str) -> str:
    import os
    import tempfile

    with tempfile.NamedTemporaryFile(mode='w+', delete=False, encoding='utf-8') as prompt_file:
        prompt_file.write(prompt)
        prompt_file_path = prompt_file.name

    with tempfile.NamedTemporaryFile(mode='w+', delete=False, encoding='utf-8') as out_file:
        output_file_path = out_file.name

    command = [
        "codex.cmd", "exec",
        "--dangerously-bypass-approvals-and-sandbox",
        "-o", output_file_path
    ]

    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"

    try:
        with open(prompt_file_path, "r", encoding="utf-8") as stdin_f:
            result = subprocess.run(
                command,
                stdin=stdin_f,
                capture_output=True,
                text=True,
                encoding='utf-8',
                errors='replace',
                timeout=600,
                env=env,
            )

        if result.returncode != 0:
            raise RuntimeError(f"Codex failed with code {result.returncode}:\n{result.stderr}")

        with open(output_file_path, 'r', encoding='utf-8', errors='replace') as f:
            response = f.read()

        code_lines = []
        in_code = False
        for line in response.splitlines():
            if line.startswith("```tsx") or line.startswith("```typescript") or line.startswith("```react"):
                in_code = True
                continue
            elif line.startswith("```") and in_code:
                break
            if in_code:
                code_lines.append(line)

        return "\n".join(code_lines) if code_lines else strip_code_fences(response)
    finally:
        Path(prompt_file_path).unlink(missing_ok=True)
        Path(output_file_path).unlink(missing_ok=True)
