#!/usr/bin/env python3
import argparse
from pathlib import Path

from pipeline_common import get_pipeline_dir, get_video_output_dir, load_json, save_json
from scene_planner.page_plan import build_fallback_page_plan, compile_render_plan

DEFAULT_TEMPLATE_ID = 'DailyAiNewsDynamicV4'


def main() -> int:
    parser = argparse.ArgumentParser(description='Build final master_timeline.json for rendering.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument('--template-id', default=DEFAULT_TEMPLATE_ID)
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
    page_plan_path = pipeline_dir / 'page_plan.json'
    page_plan = load_json(page_plan_path) if page_plan_path.exists() else build_fallback_page_plan(scene_plan, tts_manifest)

    tts_by_scene = {item['sceneId']: item for item in tts_manifest['scenes']}
    captions_by_scene = {item['sceneId']: item for item in caption_timeline['scenes']}
    visuals_by_scene = {item['sceneId']: item for item in visual_manifest.get('scenes', [])}
    visual_pages_by_scene = {}
    for page in visual_manifest.get('pages', []):
        visual_pages_by_scene.setdefault(page['sourceSceneId'], []).append(page)
    audio_by_scene = {item['sceneId']: item for item in selected_audio_plan['sceneSelections']}
    render_plan = compile_render_plan(
        scene_plan,
        page_plan,
        tts_manifest,
        caption_timeline,
        selected_audio_plan,
        initialOffsetMs=1500,
        endingPadMs=1000,
    )

    current_ms = 1500
    scenes = []
    for scene in scene_plan['scenes']:
        scene_id = scene['sceneId']
        tts = tts_by_scene[scene_id]
        caption_info = captions_by_scene[scene_id]
        audio = audio_by_scene[scene_id]
        duration_ms = int(tts['durationMs'])
        pause_after_ms = int(scene['duration']['pauseAfterMs'])
        scene_start = current_ms
        scene_end = scene_start + duration_ms + pause_after_ms
        page_entries = visual_pages_by_scene.get(scene_id, [])
        legacy_visual = visuals_by_scene.get(scene_id, {}).get('visual')

        highlight_sfx = []
        for item in audio['resolvedPlacements']['highlightSfx']:
            highlight_sfx.append(
                {
                    'assetId': item['assetId'],
                    'file': item['file'],
                    'atMs': scene_start + int(item['atSceneOffsetMs']),
                    'volumeDb': item['volumeDb'],
                    'reason': item['reason'],
                }
            )

        scenes.append(
            {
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
                'visual': page_entries[0]['visual'] if page_entries else legacy_visual,
                'pageVisuals': page_entries,
                'audio': {
                    'sceneSelection': audio['selection'],
                    'highlightSfx': highlight_sfx,
                    'ambience': audio['resolvedPlacements']['ambience'],
                },
            }
        )
        current_ms = scene_end

    payload = {
        'version': 2,
        'templateId': args.template_id,
        'videoId': f"daily-ai-news-{args.date}-{latest['runStem']}",
        'title': video_input['article']['title'],
        'language': 'vi-VN',
        'format': '9:16',
        'totalDurationMs': render_plan['video']['totalDurationMs'],
        'article': video_input['article'],
        'renderPlan': render_plan,
        'audio': {
            'backgroundMusic': selected_audio_plan['videoAudio']['backgroundMusic'],
            'segments': scenes,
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
