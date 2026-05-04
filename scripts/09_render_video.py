#!/usr/bin/env python3
import argparse
import json
import shutil
import subprocess
from pathlib import Path

from pipeline_common import get_pipeline_dir, load_json


def copy_audio(src: Path, dest_dir: Path) -> str:
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / src.name
    shutil.copy2(src, target)
    return target.name


def main() -> int:
    parser = argparse.ArgumentParser(description='Stage runtime assets and render final video from master_timeline.json.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    timeline_path = pipeline_dir / 'master_timeline.json'
    timeline = load_json(timeline_path)

    remotion_root = project_root / 'tools' / 'remotion'
    runtime_audio_dir = remotion_root / 'public' / 'runtime' / args.date / latest['runStem']
    runtime_audio_dir.mkdir(parents=True, exist_ok=True)

    bgm = timeline['globalAudio'].get('backgroundMusic')
    if not bgm:
        raise RuntimeError('No background music selected in master_timeline.json')
    bgm_src = project_root / bgm['file']
    bgm_name = copy_audio(bgm_src, runtime_audio_dir)

    remotion_props = {
        'videoId': timeline['video']['videoId'],
        'title': timeline['article']['title'],
        'language': 'vi',
        'format': 'short',
        'totalDurationMs': timeline['video']['totalDurationMs'],
        'audio': {
            'backgroundMusic': {
                'webSrc': f'/runtime/{args.date}/{latest["runStem"]}/{bgm_name}',
                'volumeWhenVoiceDb': bgm.get('duck_under_voice_db', -28),
                'volumeWhenNoVoiceDb': bgm.get('recommended_volume_db', -24),
                'fadeInMs': 1200,
                'fadeOutMs': 1500,
            },
            'segments': [],
        },
        'output': timeline['output'],
    }

    for scene in timeline['scenes']:
        tts_src = project_root / scene['voice']['file']
        tts_name = copy_audio(tts_src, runtime_audio_dir)
        caption_payload = load_json(project_root / scene['captions']['captionFile'])
        segment = {
            'id': scene['sceneId'],
            'text': scene['screenText'] or scene['spokenText'],
            'ttsPath': scene['voice']['file'],
            'webSrc': f'/runtime/{args.date}/{latest["runStem"]}/{tts_name}',
            'startMs': scene['startMs'],
            'durationMs': scene['voice']['durationMs'],
            'pauseAfterMs': scene['pauseAfterMs'],
            'needHighlight': bool(scene['audio']['highlightSfx']),
            'captionMode': caption_payload.get('mode', scene['captions'].get('mode', 'phrase_v1')),
            'captions': caption_payload.get('phrases', []),
            'sceneType': scene.get('sceneType'),
            'headlineText': scene.get('screenText'),
            'bodyText': scene.get('spokenText'),
            'visual': scene.get('visual', {}),
            'sfx': [],
        }
        for sfx in scene['audio']['highlightSfx']:
            sfx_src = project_root / sfx['file']
            sfx_name = copy_audio(sfx_src, runtime_audio_dir)
            segment['sfx'].append({
                'type': 'highlight',
                'path': sfx['file'],
                'webSrc': f'/runtime/{args.date}/{latest["runStem"]}/{sfx_name}',
                'atMs': sfx['atMs'],
                'volumeDb': sfx['volumeDb'],
            })
        remotion_props['audio']['segments'].append(segment)

    output_path = project_root / timeline['output']['videoPath']
    output_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path = project_root / timeline['output']['metadataPath']
    metadata_path.parent.mkdir(parents=True, exist_ok=True)

    props_json = json.dumps(remotion_props, ensure_ascii=False)
    command = ['npx', 'remotion', 'render', 'src/index.ts', 'DailyAiNewsV2', str(output_path), '--props', props_json]
    result = subprocess.run(command, cwd=remotion_root, text=True)
    if result.returncode != 0:
        raise SystemExit(result.returncode)

    metadata = {
        'date': args.date,
        'runStem': latest['runStem'],
        'videoId': timeline['video']['videoId'],
        'title': timeline['article']['title'],
        'sceneCount': len(timeline['scenes']),
        'videoPath': str(output_path.relative_to(project_root)),
        'timelinePath': str(timeline_path.relative_to(project_root)),
    }
    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'output': str(output_path), 'metadata': str(metadata_path)}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
