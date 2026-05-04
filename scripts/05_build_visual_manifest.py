#!/usr/bin/env python3
import argparse
from pathlib import Path

from pipeline_common import get_pipeline_dir, load_json, save_json


def main() -> int:
    parser = argparse.ArgumentParser(description='Build visual manifest resolved to actual TTS durations.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    scene_plan = load_json(pipeline_dir / 'scene_plan.json')
    tts_manifest = load_json(pipeline_dir / 'tts_manifest.json')
    tts_by_scene = {item['sceneId']: item for item in tts_manifest['scenes']}

    scenes = []
    for scene in scene_plan['scenes']:
        tts = tts_by_scene[scene['sceneId']]
        visual_type = scene['visualPlan']['type']
        component = {
            'text_plus_background': 'HeadlineCard',
            'headline_card': 'HeadlineCard',
            'text_panel': 'TextPanel',
            'highlight_card': 'HighlightCard',
            'summary_card': 'SummaryCard',
            'cta_card': 'CtaCard',
        }.get(visual_type, 'TextPanel')
        scenes.append({
            'sceneId': scene['sceneId'],
            'sceneDurationMs': tts['durationMs'],
            'visual': {
                'component': component,
                'backgroundStyle': 'gradient_blue_purple',
                'animationPreset': 'fade_up',
                'headlineText': scene['screenText'],
                'bodyText': scene['spokenText'],
                'visualRole': scene['visualPlan']['role'],
                'importance': scene['visualPlan']['importance'],
            },
        })

    payload = {
        'version': 1,
        'scenes': scenes,
    }
    save_json(pipeline_dir / 'visual_manifest.json', payload)
    print(pipeline_dir / 'visual_manifest.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
