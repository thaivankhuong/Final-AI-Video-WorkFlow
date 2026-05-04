#!/usr/bin/env python3
import argparse
from pathlib import Path

from pipeline_common import get_pipeline_dir, get_video_output_dir, load_json, save_json


def main() -> int:
    parser = argparse.ArgumentParser(description='Build final master_timeline.json for rendering.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    video_output_dir = get_video_output_dir(project_root, args.date, latest['runStem'])

    video_input = load_json(pipeline_dir / 'video_input.json')
    scene_plan = load_json(pipeline_dir / 'scene_plan.json')
    tts_manifest = load_json(pipeline_dir / 'tts_manifest.json')
    caption_timeline = load_json(pipeline_dir / 'captions' / 'caption_timeline.json')
    visual_manifest = load_json(pipeline_dir / 'visual_manifest.json')
    selected_audio_plan = load_json(pipeline_dir / 'selected_audio_plan.json')

    tts_by_scene = {item['sceneId']: item for item in tts_manifest['scenes']}
    captions_by_scene = {item['sceneId']: item for item in caption_timeline['scenes']}
    visuals_by_scene = {item['sceneId']: item for item in visual_manifest['scenes']}
    audio_by_scene = {item['sceneId']: item for item in selected_audio_plan['sceneSelections']}

    current_ms = 1500
    scenes = []
    for scene in scene_plan['scenes']:
        scene_id = scene['sceneId']
        tts = tts_by_scene[scene_id]
        caption_info = captions_by_scene[scene_id]
        visual = visuals_by_scene[scene_id]
        audio = audio_by_scene[scene_id]
        duration_ms = int(tts['durationMs'])
        pause_after_ms = int(scene['duration']['pauseAfterMs'])
        scene_start = current_ms
        scene_end = scene_start + duration_ms + pause_after_ms

        highlight_sfx = []
        for item in audio['resolvedPlacements']['highlightSfx']:
            highlight_sfx.append({
                'assetId': item['assetId'],
                'file': item['file'],
                'atMs': scene_start + int(item['atSceneOffsetMs']),
                'volumeDb': item['volumeDb'],
                'reason': item['reason'],
            })

        scenes.append({
            'sceneId': scene_id,
            'sceneType': scene['sceneType'],
            'startMs': scene_start,
            'endMs': scene_end,
            'spokenText': scene['spokenText'],
            'screenText': scene['screenText'],
            'voice': {
                'file': tts['voiceFile'],
                'subtitleFile': tts['subtitleFile'],
                'durationMs': duration_ms,
            },
            'pauseAfterMs': pause_after_ms,
            'captions': {
                'captionFile': caption_info['captionFile'],
                'subtitleFile': caption_info['subtitleFile'],
                'mode': caption_info.get('mode', 'phrase_v1'),
                'phraseCount': caption_info.get('phraseCount', 0),
            },
            'visual': visual['visual'],
            'audio': {
                'sceneSelection': audio['selection'],
                'highlightSfx': highlight_sfx,
                'ambience': audio['resolvedPlacements']['ambience'],
            },
        })
        current_ms = scene_end

    payload = {
        'version': 1,
        'video': {
            'videoId': f"daily-ai-news-{args.date}-{latest['runStem']}",
            'runStem': latest['runStem'],
            'title': video_input['article']['title'],
            'format': '9:16',
            'fps': 30,
            'width': 1080,
            'height': 1920,
            'language': 'vi-VN',
            'totalDurationMs': current_ms + 1000,
        },
        'article': video_input['article'],
        'globalAudio': {
            'backgroundMusic': selected_audio_plan['videoAudio']['backgroundMusic'],
        },
        'scenes': scenes,
        'output': {
            'videoPath': str((video_output_dir / 'final.mp4').relative_to(project_root)),
            'metadataPath': str((video_output_dir / 'metadata.json').relative_to(project_root)),
        },
    }

    save_json(pipeline_dir / 'master_timeline.json', payload)
    print(pipeline_dir / 'master_timeline.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
