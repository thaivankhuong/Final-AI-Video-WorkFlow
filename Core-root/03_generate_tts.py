#!/usr/bin/env python3
import argparse
import concurrent.futures
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path

from pipeline_common import ffprobe_duration_ms, get_pipeline_dir, load_json, now_iso, to_windows_path, save_json

DEFAULT_MMX_VOICE = 'Vietnamese_polished_Announcer_v3'
DEFAULT_MMX_SPEED = 1.20


def run_powershell(command: str) -> subprocess.CompletedProcess:
    wrapped_command = f"[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; {command}"
    result = subprocess.run(
        ['powershell.exe', '-NoProfile', '-Command', wrapped_command],
        capture_output=True,
        text=False,
    )
    return subprocess.CompletedProcess(
        result.args,
        result.returncode,
        stdout=result.stdout.decode('utf-8', errors='replace'),
        stderr=result.stderr.decode('utf-8', errors='replace'),
    )


def main() -> int:
    parser = argparse.ArgumentParser(description='Generate one TTS file per scene using Windows mmx from WSL.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--voice', default=DEFAULT_MMX_VOICE)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    scene_plan = load_json(pipeline_dir / 'scene_plan.json')

    tts_dir = pipeline_dir / 'tts'
    log_dir = pipeline_dir / 'logs' / 'mmx'
    tts_dir.mkdir(parents=True, exist_ok=True)
    log_dir.mkdir(parents=True, exist_ok=True)

    manifest = {
        'version': 1,
        'generatedAt': now_iso(),
        'voice': args.voice,
        'speed': DEFAULT_MMX_SPEED,
        'provider': 'mmx',
        'scenes': [],
    }
    manifest_lock = threading.Lock()

    def process_scene(scene):
        scene_id = scene['sceneId']
        text = scene['spokenText']
        out_path = tts_dir / f'{scene_id}.mp3'
        srt_path = tts_dir / f'{scene_id}.srt'
        log_path = log_dir / f'{scene_id}.log'

        if out_path.exists() and srt_path.exists() and not args.force:
            duration_ms = ffprobe_duration_ms(out_path)
            with manifest_lock:
                manifest['scenes'].append({
                    'sceneId': scene_id,
                    'voiceFile': str(out_path.relative_to(project_root)),
                    'subtitleFile': str(srt_path.relative_to(project_root)),
                    'durationMs': duration_ms,
                    'status': 'skipped-existing',
                    'voice': args.voice,
                    'speed': DEFAULT_MMX_SPEED,
                    'text': text,
                })
            return

        with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as tf:
            tf.write(text)
            tmp_path = Path(tf.name)

        try:
            win_text_path = to_windows_path(tmp_path)
            win_out_path = to_windows_path(out_path)
            ps_command = (
                f"mmx speech synthesize --text-file '{win_text_path}' --voice '{args.voice}' --speed {DEFAULT_MMX_SPEED:.2f} --subtitles --out '{win_out_path}' --output json --non-interactive"
            )
            result = run_powershell(ps_command)
            log_path.write_text('\n'.join([
                f'COMMAND: {ps_command}',
                f'EXIT: {result.returncode}',
                'STDOUT:',
                result.stdout,
                'STDERR:',
                result.stderr,
            ]), encoding='utf-8')
            if result.returncode != 0:
                raise RuntimeError(f'mmx failed for {scene_id}. See {log_path}')
            if not out_path.exists():
                raise RuntimeError(f'mmx reported success but output file missing: {out_path}')

            temp_srt = out_path.with_suffix('.srt')
            if temp_srt.exists() and temp_srt != srt_path:
                shutil.move(str(temp_srt), str(srt_path))
            elif temp_srt.exists():
                pass
            else:
                raise RuntimeError(f'mmx did not produce subtitle file for {scene_id}: {temp_srt}')

            duration_ms = ffprobe_duration_ms(out_path)
            with manifest_lock:
                manifest['scenes'].append({
                    'sceneId': scene_id,
                    'voiceFile': str(out_path.relative_to(project_root)),
                    'subtitleFile': str(srt_path.relative_to(project_root)),
                    'durationMs': duration_ms,
                    'sampleRate': 32000,
                    'status': 'generated',
                    'voice': args.voice,
                    'speed': DEFAULT_MMX_SPEED,
                    'text': text,
                })
        finally:
            tmp_path.unlink(missing_ok=True)

    max_workers = min(4, len(scene_plan['scenes']))
    with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as executor:
        executor.map(process_scene, scene_plan['scenes'])

    # Sort scenes by sceneId to keep deterministic order
    manifest['scenes'].sort(key=lambda s: s['sceneId'])
    save_json(pipeline_dir / 'tts_manifest.json', manifest)
    print(pipeline_dir / 'tts_manifest.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
