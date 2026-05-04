#!/usr/bin/env python3
import argparse
import json
import shutil
import subprocess
from pathlib import Path


def copy_audio(src: Path, dest_dir: Path) -> str:
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / src.name
    shutil.copy2(src, target)
    return target.name


def main() -> int:
    parser = argparse.ArgumentParser(description='Stage runtime assets and render Remotion video.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    root = Path(args.project_root)
    job_dir = root / 'content' / 'scripts' / 'daily-ai-news' / args.date
    timeline_path = job_dir / 'timeline.json'
    if not timeline_path.exists():
        raise FileNotFoundError(f'Missing timeline.json: {timeline_path}')

    timeline = json.loads(timeline_path.read_text(encoding='utf-8'))
    remotion_root = root / 'tools' / 'remotion'
    runtime_audio_dir = remotion_root / 'public' / 'runtime' / args.date
    runtime_audio_dir.mkdir(parents=True, exist_ok=True)

    bgm_src = root / timeline['audio']['backgroundMusic']['path']
    bgm_name = copy_audio(bgm_src, runtime_audio_dir)
    timeline['audio']['backgroundMusic']['webSrc'] = f'/runtime/{args.date}/{bgm_name}'

    for segment in timeline['audio']['segments']:
        tts_src = root / segment['ttsPath']
        tts_name = copy_audio(tts_src, runtime_audio_dir)
        segment['webSrc'] = f'/runtime/{args.date}/{tts_name}'
        for sfx in segment.get('sfx', []):
            sfx_src = root / sfx['path']
            sfx_name = copy_audio(sfx_src, runtime_audio_dir)
            sfx['webSrc'] = f'/runtime/{args.date}/{sfx_name}'

    output_path = root / timeline['output']['videoPath']
    output_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path = root / timeline['output']['metadataPath']
    metadata_path.parent.mkdir(parents=True, exist_ok=True)

    props_json = json.dumps(timeline, ensure_ascii=False)
    command = ['npx', 'remotion', 'render', 'src/index.ts', 'DailyAiNews', str(output_path), '--props', props_json]
    result = subprocess.run(command, cwd=remotion_root, text=True)
    if result.returncode != 0:
        raise SystemExit(result.returncode)

    metadata = {
        'date': args.date,
        'videoId': timeline['videoId'],
        'title': timeline['title'],
        'segmentCount': len(timeline['audio']['segments']),
        'videoPath': str(output_path.relative_to(root)),
    }
    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'output': str(output_path), 'metadata': str(metadata_path)}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
