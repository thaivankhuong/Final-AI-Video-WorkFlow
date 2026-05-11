#!/usr/bin/env python3
import argparse
from pathlib import Path
from typing import Any

from pipeline_common import get_pipeline_dir, load_json, save_json
from scene_planner.page_plan import PAGE_TYPE_TO_COMPONENT, build_fallback_page_plan


LEGACY_COMPONENT_BY_VISUAL_TYPE = {
    'text_plus_background': 'HeadlineCard',
    'headline_card': 'HeadlineCard',
    'text_panel': 'TextPanel',
    'highlight_card': 'HighlightCard',
    'summary_card': 'SummaryCard',
    'cta_card': 'CtaCard',
}


PAGE_BACKGROUND_BY_TYPE = {
    'hook_blast': 'gradient_hook_fire',
    'stat_spotlight': 'gradient_stat_signal',
    'timeline_flow': 'gradient_timeline_blue',
    'comparison_split': 'gradient_conflict_split',
    'quote_focus': 'gradient_quote_glow',
    'explainer_stack': 'gradient_explainer_grid',
    'impact_matrix': 'gradient_impact_alert',
    'takeaway_punch': 'gradient_summary_gold',
}


PAGE_ANIMATION_BY_TYPE = {
    'hook_blast': 'shock_zoom',
    'stat_spotlight': 'count_focus',
    'timeline_flow': 'timeline_sweep',
    'comparison_split': 'split_reveal',
    'quote_focus': 'focus_pulse',
    'explainer_stack': 'stack_reveal',
    'impact_matrix': 'impact_flash',
    'takeaway_punch': 'resolve_glow',
}


def build_visual_manifest(scene_plan: dict[str, Any], tts_manifest: dict[str, Any], page_plan: dict[str, Any] | None = None) -> dict[str, Any]:
    tts_by_scene = {item['sceneId']: item for item in tts_manifest['scenes']}

    if page_plan and page_plan.get('pages'):
        pages = []
        for page in page_plan['pages']:
            scene = next(scene for scene in scene_plan['scenes'] if scene['sceneId'] == page['sourceSceneId'])
            pages.append({
                'pageId': page['pageId'],
                'sourceSceneId': page['sourceSceneId'],
                'pageType': page['pageType'],
                'durationMs': int(page.get('durationMs') or page.get('durationHintMs') or tts_by_scene[page['sourceSceneId']]['durationMs']),
                'visual': {
                    'component': PAGE_TYPE_TO_COMPONENT.get(page['pageType'], 'ExplainerStackPage'),
                    'backgroundStyle': PAGE_BACKGROUND_BY_TYPE.get(page['pageType'], 'gradient_explainer_grid'),
                    'animationPreset': PAGE_ANIMATION_BY_TYPE.get(page['pageType'], 'stack_reveal'),
                    'headlineText': page.get('headline') or scene['screenText'],
                    'bodyText': page.get('subheadline') or scene['spokenText'],
                    'visualRole': page.get('visualEmphasis') or scene['visualPlan']['role'],
                    'importance': scene['visualPlan']['importance'],
                    'supportingPoints': page.get('supportingPoints', []),
                    'keyStat': page.get('keyStat', ''),
                    'quoteText': page.get('quoteText', ''),
                    'motionEnergy': page.get('motionEnergy', 'medium'),
                    'transitionHint': page.get('transitionHint', 'signal_wipe'),
                },
            })
        return {
            'version': 2,
            'pages': pages,
        }

    scenes = []
    for scene in scene_plan['scenes']:
        tts = tts_by_scene[scene['sceneId']]
        visual_type = scene['visualPlan']['type']
        component = LEGACY_COMPONENT_BY_VISUAL_TYPE.get(visual_type, 'TextPanel')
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
    return {
        'version': 1,
        'scenes': scenes,
    }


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
    page_plan_path = pipeline_dir / 'page_plan.json'
    page_plan = load_json(page_plan_path) if page_plan_path.exists() else build_fallback_page_plan(scene_plan, tts_manifest)

    payload = build_visual_manifest(scene_plan, tts_manifest, page_plan)
    save_json(pipeline_dir / 'visual_manifest.json', payload)
    print(pipeline_dir / 'visual_manifest.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
