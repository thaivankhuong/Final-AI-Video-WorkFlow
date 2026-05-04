#!/usr/bin/env python3
import argparse
import json
import subprocess
from pathlib import Path


def ffprobe_duration_ms(audio_path: Path) -> int:
    result = subprocess.run([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(audio_path)
    ], capture_output=True, text=True, check=True)
    seconds = float(result.stdout.strip())
    return int(round(seconds * 1000))


def main() -> int:
    parser = argparse.ArgumentParser(description='Build audio-design.json and timeline.json from segments + generated TTS.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    root = Path(args.project_root)
    job_dir = root / 'content' / 'scripts' / 'daily-ai-news' / args.date
    segments_path = job_dir / 'segments.json'
    data = json.loads(segments_path.read_text(encoding='utf-8'))

    bgm_path = root / 'assets' / 'music' / 'background' / 'news' / 'bg_001.mp3'
    highlight_path = root / 'assets' / 'music' / 'highlight' / 'impact' / 'soft_hit_001.mp3'
    if not bgm_path.exists():
        raise FileNotFoundError(bgm_path)
    if not highlight_path.exists():
        raise FileNotFoundError(highlight_path)

    audio_design = {
        'backgroundMusic': {
            'mood': 'news',
            'path': str(bgm_path.relative_to(root)),
            'volumeWhenVoiceDb': -22,
            'volumeWhenNoVoiceDb': -14,
            'fadeInMs': 1000,
            'fadeOutMs': 1500,
        },
        'highlightPolicy': {
            'enabled': True,
            'maxPerMinute': 6,
            'defaultVolumeDb': -12,
        },
        'transitionPolicy': {
            'enabled': False,
            'defaultVolumeDb': -16,
            'playBeforeSceneChangeMs': 200,
        },
    }

    segments = []
    current_start_ms = 2000
    for index, segment in enumerate(data['segments']):
        tts_path = root / 'generated' / 'tts' / args.date / f"segment_{segment['id']}.mp3"
        if not tts_path.exists():
            raise FileNotFoundError(f'Missing TTS file: {tts_path}')
        duration_ms = ffprobe_duration_ms(tts_path)
        sfx = []
        if bool(segment.get('needHighlight')) and index == 0:
            sfx.append({
                'type': 'highlight',
                'path': str(highlight_path.relative_to(root)),
                'atMs': current_start_ms,
                'volumeDb': -12,
            })
        segments.append({
            'id': segment['id'],
            'text': segment['text'],
            'ttsPath': str(tts_path.relative_to(root)),
            'startMs': current_start_ms,
            'durationMs': duration_ms,
            'pauseAfterMs': int(segment.get('pauseAfterMs', 600)),
            'needHighlight': bool(segment.get('needHighlight', False)),
            'sfx': sfx,
        })
        current_start_ms += duration_ms + int(segment.get('pauseAfterMs', 600))

    timeline = {
        'videoId': f'daily-ai-news-{args.date}',
        'title': '5 tin AI mới nhất hôm nay',
        'language': 'vi',
        'format': 'short',
        'totalDurationMs': current_start_ms + 1200,
        'audio': {
            'backgroundMusic': audio_design['backgroundMusic'],
            'segments': segments,
        },
        'output': {
            'videoPath': f'output/videos/daily-ai-news/{args.date}/final.mp4',
            'metadataPath': f'output/videos/daily-ai-news/{args.date}/metadata.json',
        },
    }

    (job_dir / 'audio-design.json').write_text(json.dumps(audio_design, ensure_ascii=False, indent=2), encoding='utf-8')
    (job_dir / 'timeline.json').write_text(json.dumps(timeline, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'audioDesign': str(job_dir / 'audio-design.json'), 'timeline': str(job_dir / 'timeline.json')}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
