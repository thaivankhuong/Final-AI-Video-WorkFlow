#!/usr/bin/env python3
import argparse
import json
import os
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True)


def to_windows_path(path: Path) -> str:
    result = subprocess.run(['wslpath', '-w', str(path)], capture_output=True, text=True, check=True)
    return result.stdout.strip()


def main() -> int:
    parser = argparse.ArgumentParser(description='Generate one TTS file per segment using Windows mmx from WSL.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--voice', default='Vietnamese_kindhearted_girl')
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()

    root = Path(args.project_root)
    segments_path = root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'segments.json'
    out_dir = root / 'generated' / 'tts' / args.date
    log_dir = root / 'logs' / 'mmx' / args.date
    out_dir.mkdir(parents=True, exist_ok=True)
    log_dir.mkdir(parents=True, exist_ok=True)

    data = json.loads(segments_path.read_text(encoding='utf-8'))
    manifest = {
        'date': args.date,
        'voice': args.voice,
        'generatedAt': datetime.now(timezone.utc).isoformat(),
        'segments': [],
    }

    for segment in data['segments']:
        seg_id = segment['id']
        text = segment['text']
        out_path = out_dir / f'segment_{seg_id}.mp3'
        log_path = log_dir / f'segment_{seg_id}.log'

        if out_path.exists() and not args.force:
            manifest['segments'].append({'id': seg_id, 'path': str(out_path.relative_to(root)), 'status': 'skipped-existing'})
            continue

        with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as tf:
            tf.write(text)
            tmp_path = Path(tf.name)

        try:
            win_text_path = to_windows_path(tmp_path)
            win_out_path = to_windows_path(out_path)
            ps_command = (
                f"mmx speech synthesize --text-file '{win_text_path}' --voice '{args.voice}' --out '{win_out_path}' --non-interactive"
            )
            result = run(['powershell.exe', '-NoProfile', '-Command', ps_command])
            log_body = "\n".join([
                f"COMMAND: {ps_command}",
                f"EXIT: {result.returncode}",
                'STDOUT:',
                result.stdout,
                'STDERR:',
                result.stderr,
                '',
            ])
            log_path.write_text(log_body, encoding='utf-8')
            if result.returncode != 0:
                raise RuntimeError(f'mmx failed for segment {seg_id}. See {log_path}')
            if not out_path.exists():
                raise RuntimeError(f'mmx reported success but output file was not created: {out_path}')
            manifest['segments'].append({'id': seg_id, 'path': str(out_path.relative_to(root)), 'status': 'generated'})
        finally:
            try:
                tmp_path.unlink(missing_ok=True)
            except Exception:
                pass

    manifest_path = out_dir / 'voice_manifest.json'
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'manifest': str(manifest_path), 'segmentCount': len(manifest['segments'])}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
