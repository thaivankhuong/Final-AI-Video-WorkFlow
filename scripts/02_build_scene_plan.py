#!/usr/bin/env python3
import argparse
import json
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from pipeline_common import get_pipeline_dir, load_json, now_iso, parse_mmx_json_output, save_json, to_windows_path
from scene_planner.claim_units import extract_claim_units
from scene_planner.constants import (
    ALLOWED_PLANNER_MODES,
    ALLOWED_VISUAL_PLAN_TYPES,
    AUDIO_POLICY_REQUIRED_FIELDS,
    CAPTION_PLAN_REQUIRED_FIELDS,
    DEFAULT_CAPTION_PLAN,
    DEFAULT_PLANNER_MODE,
    DURATION_RULES,
    LEGACY_SCENE_PLAN_REQUIRED_FIELDS,
    SCENE_COUNT_RULES,
    VISUAL_PLAN_REQUIRED_FIELDS,
)
from scene_planner.editorial_scene_plan import build_scene_plan_v2, compile_scene_plan_v2_to_legacy
from scene_planner.mmx_prompt import build_mmx_editorial_prompt
from scene_planner.narration_rewrite import rewrite_scene_plan_v2
from scene_planner.story_beats import build_story_beats
from scene_planner.validate_scene_plan import validate_scene_plan, validate_scene_plan_v2

EDITORIAL_INTERMEDIATE_ARTIFACTS = ['claim_units.json', 'story_beats.json', 'scene_plan_v2.json']


def heuristic_scene_type(index: int, total: int) -> str:
    if index == 1:
        return 'hook'
    if index == total:
        return 'summary'
    if index == 2:
        return 'news'
    if index == total - 1:
        return 'important'
    return 'explain'


def default_tts_for(scene_type: str) -> dict[str, Any]:
    mapping = {
        'hook': {'voiceStyle': 'curious_high_energy', 'speed': 1.05, 'emotion': 'curious', 'energy': 'high', 'pauseAfterMs': 600},
        'news': {'voiceStyle': 'neutral_professional', 'speed': 0.98, 'emotion': 'neutral_professional', 'energy': 'medium', 'pauseAfterMs': 500},
        'explain': {'voiceStyle': 'calm_explain', 'speed': 0.94, 'emotion': 'calm_explain', 'energy': 'low', 'pauseAfterMs': 600},
        'important': {'voiceStyle': 'serious_focus', 'speed': 0.92, 'emotion': 'serious', 'energy': 'medium', 'pauseAfterMs': 750},
        'summary': {'voiceStyle': 'warm_confident', 'speed': 0.96, 'emotion': 'warm_confident', 'energy': 'medium', 'pauseAfterMs': 700},
        'cta': {'voiceStyle': 'friendly', 'speed': 1.0, 'emotion': 'friendly', 'energy': 'medium', 'pauseAfterMs': 500},
    }
    return mapping.get(scene_type, mapping['explain'])


def default_visual_for(scene_type: str) -> dict[str, Any]:
    mapping = {
        'hook': {'role': 'headline_hook', 'type': 'text_plus_background', 'sourceMode': 'graphic_background', 'importance': 'high'},
        'news': {'role': 'news_context', 'type': 'headline_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
        'explain': {'role': 'explainer_card', 'type': 'text_panel', 'sourceMode': 'graphic_background', 'importance': 'medium'},
        'important': {'role': 'key_takeaway', 'type': 'highlight_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
        'summary': {'role': 'summary_wrapup', 'type': 'summary_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
        'cta': {'role': 'call_to_action', 'type': 'cta_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
    }
    visual = mapping.get(scene_type, mapping['explain']).copy()
    if visual['type'] not in ALLOWED_VISUAL_PLAN_TYPES:
        raise ValueError(f"Unsupported visual type for scene_type={scene_type}: {visual['type']}")
    return visual


def default_audio_policy(scene_type: str) -> dict[str, Any]:
    selector_scene_type = 'daily_ai_news'
    moods = ['modern', 'clean']
    need_highlight = scene_type in {'hook', 'important'}
    return {
        'selectorSceneType': selector_scene_type,
        'targetMoods': moods,
        'needHighlightSfx': need_highlight,
        'allowAmbience': False,
    }


def build_planner_metadata(
    planner_type: str,
    *,
    model: str | None,
    stage: str,
    implementation_status: str,
    fallback_reason: str | None = None,
    intermediate_artifacts: list[str] | None = None,
    warnings: list[str] | None = None,
) -> dict[str, Any]:
    metadata: dict[str, Any] = {
        'type': planner_type,
        'model': model,
        'stage': stage,
        'implementationStatus': implementation_status,
        'intermediateArtifacts': intermediate_artifacts or [],
        'contractLock': {
            'sceneFields': list(LEGACY_SCENE_PLAN_REQUIRED_FIELDS),
            'captionPlanFields': list(CAPTION_PLAN_REQUIRED_FIELDS),
            'visualPlanFields': list(VISUAL_PLAN_REQUIRED_FIELDS),
            'audioPolicyFields': list(AUDIO_POLICY_REQUIRED_FIELDS),
        },
        'editorialTargets': {
            'sceneCountRules': SCENE_COUNT_RULES,
            'durationRules': DURATION_RULES,
            'contentSourceFlow': ['article/content', 'claim_units', 'story_beats', 'scene_plan_v2', 'scene_plan'],
        },
    }
    if fallback_reason:
        metadata['fallbackReason'] = fallback_reason
    if warnings:
        metadata['warnings'] = warnings
    return metadata


def build_heuristic_plan(video_input: dict[str, Any]) -> dict[str, Any]:
    segments = video_input['narration']['segments']
    total = len(segments)
    scenes = []
    for item in segments:
        scene_type = heuristic_scene_type(item['index'], total)
        tts = default_tts_for(scene_type)
        scene_id = f"scene_{item['index']:03d}"
        screen_text = item['text'].replace('\\n', ' ').replace('\n', ' ').strip()
        if len(screen_text) > 80:
            screen_text = screen_text[:77].rstrip() + '...'
        scenes.append({
            'sceneId': scene_id,
            'sceneIndex': item['index'],
            'sceneType': scene_type,
            'purpose': f'{scene_type} scene for AI news short video',
            'contentSummary': item['text'],
            'spokenText': item['text'],
            'screenText': screen_text,
            'duration': {
                'estimatedDurationMs': int(round(float(item.get('estimatedDurationSec', 0)) * 1000)),
                'actualVoiceDurationMs': None,
                'pauseAfterMs': tts['pauseAfterMs'],
            },
            'tts': {
                'voiceStyle': tts['voiceStyle'],
                'speed': tts['speed'],
                'emotion': tts['emotion'],
                'energy': tts['energy'],
                'voice': 'Vietnamese_kindhearted_girl',
                'languageBoost': 'vi',
                'voiceFile': None,
            },
            'captionPlan': dict(DEFAULT_CAPTION_PLAN),
            'visualPlan': default_visual_for(scene_type),
            'audioPolicy': default_audio_policy(scene_type),
        })
    return {
        'version': 1,
        'generatedAt': now_iso(),
        'planner': build_planner_metadata(
            'heuristic',
            model=None,
            stage='legacy',
            implementation_status='stable',
        ),
        'videoInputRef': 'video_input.json',
        'scenes': scenes,
    }


def build_mmx_prompt(video_input: dict[str, Any]) -> str:
    return (
        'Bạn là planner cho video AI news tiếng Việt. '
        'Hãy chuyển dữ liệu sau thành JSON object thuần, không markdown, không giải thích. '
        'Schema phải có: version, planner, videoInputRef, scenes[]. '
        'Mỗi scene cần các field: sceneId, sceneIndex, sceneType, purpose, contentSummary, spokenText, screenText, '
        'duration{estimatedDurationMs, actualVoiceDurationMs, pauseAfterMs}, '
        'tts{voiceStyle,speed,emotion,energy,voice,languageBoost,voiceFile}, '
        'captionPlan{mode,display,maxLines,maxWordsPerLine,position,style,highlightMode}, '
        'visualPlan{role,type,sourceMode,importance}, '
        'audioPolicy{selectorSceneType,targetMoods,needHighlightSfx,allowAmbience}. '
        'Rule: first scene = hook, last scene = summary, content vẫn bám segments gốc, language = Vietnamese. '
        'Use selectorSceneType = daily_ai_news. '
        'Need highlight for hook or important scene. '
        'Input JSON: ' + json.dumps(video_input, ensure_ascii=False)
    )


def run_mmx_json_prompt(prompt: str, model: str) -> dict[str, Any]:
    messages = [{'role': 'user', 'content': prompt}]
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as tf:
        json.dump(messages, tf, ensure_ascii=False)
        temp_path = Path(tf.name)

    try:
        win_messages_path = to_windows_path(temp_path)
        ps_command = (
            f"mmx text chat --model '{model}' --messages-file '{win_messages_path}' --output json --non-interactive"
        )
        result = subprocess.run(['powershell.exe', '-NoProfile', '-Command', ps_command], capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(result.stdout + '\n' + result.stderr)
        return parse_mmx_json_output(result.stdout)
    finally:
        temp_path.unlink(missing_ok=True)


def build_scene_plan_with_mmx(video_input: dict[str, Any], model: str) -> dict[str, Any]:
    parsed = run_mmx_json_prompt(build_mmx_prompt(video_input), model)
    parsed['generatedAt'] = now_iso()
    parsed['planner'] = build_planner_metadata(
        'mmx',
        model=model,
        stage='legacy',
        implementation_status='stable',
    )
    return parsed


def save_editorial_artifacts(
    pipeline_dir: Path,
    *,
    claim_units: dict[str, Any],
    story_beats: dict[str, Any],
    scene_plan_v2: dict[str, Any],
    narration_review: dict[str, Any] | None = None,
    narration_rewrite: dict[str, Any] | None = None,
) -> None:
    save_json(pipeline_dir / 'claim_units.json', claim_units)
    save_json(pipeline_dir / 'story_beats.json', story_beats)
    save_json(pipeline_dir / 'scene_plan_v2.json', scene_plan_v2)
    if narration_review is not None:
        save_json(pipeline_dir / 'narration_review.json', narration_review)
    if narration_rewrite is not None:
        save_json(pipeline_dir / 'narration_rewrite.json', narration_rewrite)


def attach_planner_metadata(
    plan: dict[str, Any],
    *,
    planner_type: str,
    model: str | None,
    stage: str,
    implementation_status: str,
    fallback_reason: str | None = None,
    warnings: list[str] | None = None,
) -> dict[str, Any]:
    plan = dict(plan)
    plan['version'] = 1
    plan['generatedAt'] = now_iso()
    plan['videoInputRef'] = 'video_input.json'
    plan['planner'] = build_planner_metadata(
        planner_type,
        model=model,
        stage=stage,
        implementation_status=implementation_status,
        fallback_reason=fallback_reason,
        intermediate_artifacts=list(EDITORIAL_INTERMEDIATE_ARTIFACTS),
        warnings=warnings,
    )
    return plan


def build_generic_editorial_bundle(pipeline_dir: Path, video_input: dict[str, Any]) -> dict[str, Any]:
    claim_units = extract_claim_units(video_input)
    story_beats = build_story_beats(video_input, claim_units)
    scene_plan_v2_raw = build_scene_plan_v2(video_input, claim_units, story_beats)
    scene_plan_v2, narration_rewrite = rewrite_scene_plan_v2(scene_plan_v2_raw)
    v2_validation = validate_scene_plan_v2(scene_plan_v2)
    scene_plan = compile_scene_plan_v2_to_legacy(scene_plan_v2)
    scene_validation = validate_scene_plan(scene_plan)
    save_editorial_artifacts(
        pipeline_dir,
        claim_units=claim_units,
        story_beats=story_beats,
        scene_plan_v2=scene_plan_v2,
        narration_review=scene_validation.get('narrativeValidation'),
        narration_rewrite=narration_rewrite,
    )
    return {
        'claim_units': claim_units,
        'story_beats': story_beats,
        'scene_plan_v2': scene_plan_v2,
        'narration_rewrite': narration_rewrite,
        'scene_plan': scene_plan,
        'v2_validation': v2_validation,
        'scene_validation': scene_validation,
    }


def build_scene_plan_v2_with_mmx_editorial(
    video_input: dict[str, Any],
    claim_units: dict[str, Any],
    story_beats: dict[str, Any],
    fallback_scene_plan_v2: dict[str, Any],
    model: str,
) -> dict[str, Any]:
    prompt = build_mmx_editorial_prompt(
        video_input=video_input,
        claim_units=claim_units,
        story_beats=story_beats,
        fallback_scene_plan_v2=fallback_scene_plan_v2,
    )
    return run_mmx_json_prompt(prompt, model)


def main() -> int:
    parser = argparse.ArgumentParser(description='Build scene_plan.json from video_input.json.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--planner', choices=list(ALLOWED_PLANNER_MODES), default=DEFAULT_PLANNER_MODE)
    parser.add_argument('--mmx-model', default='MiniMax-M2.7')
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    video_input = load_json(pipeline_dir / 'video_input.json')

    if args.planner == 'mmx':
        try:
            plan = build_scene_plan_with_mmx(video_input, args.mmx_model)
        except Exception as exc:
            plan = build_heuristic_plan(video_input)
            plan['planner'] = build_planner_metadata(
                'heuristic-fallback',
                model=None,
                stage='legacy',
                implementation_status='stable',
                fallback_reason=str(exc),
            )
    elif args.planner == 'heuristic_editorial':
        try:
            bundle = build_generic_editorial_bundle(pipeline_dir, video_input)
            if bundle['v2_validation']['errors']:
                raise RuntimeError('scene_plan_v2 invalid: ' + '; '.join(bundle['v2_validation']['errors']))
            if bundle['scene_validation']['errors']:
                raise RuntimeError('compiled scene_plan invalid: ' + '; '.join(bundle['scene_validation']['errors']))
            plan = attach_planner_metadata(
                bundle['scene_plan'],
                planner_type='heuristic_editorial',
                model=None,
                stage='editorial_fallback',
                implementation_status='implemented',
                warnings=bundle['v2_validation']['warnings'] + bundle['scene_validation']['warnings'],
            )
        except Exception as exc:
            plan = build_heuristic_plan(video_input)
            plan['planner'] = build_planner_metadata(
                'heuristic_editorial_fallback',
                model=None,
                stage='fallback',
                implementation_status='stable',
                fallback_reason=str(exc),
                intermediate_artifacts=list(EDITORIAL_INTERMEDIATE_ARTIFACTS),
            )
    elif args.planner == 'mmx_editorial':
        fallback_reason = None
        try:
            bundle = build_generic_editorial_bundle(pipeline_dir, video_input)
            if bundle['v2_validation']['errors']:
                raise RuntimeError('generic fallback scene_plan_v2 invalid: ' + '; '.join(bundle['v2_validation']['errors']))
            mmx_scene_plan_v2 = build_scene_plan_v2_with_mmx_editorial(
                video_input,
                bundle['claim_units'],
                bundle['story_beats'],
                bundle['scene_plan_v2'],
                args.mmx_model,
            )
            rewritten_scene_plan_v2, narration_rewrite = rewrite_scene_plan_v2(mmx_scene_plan_v2)
            save_json(pipeline_dir / 'scene_plan_v2.json', rewritten_scene_plan_v2)
            save_json(pipeline_dir / 'narration_rewrite.json', narration_rewrite)
            v2_validation = validate_scene_plan_v2(rewritten_scene_plan_v2)
            if v2_validation['errors']:
                raise RuntimeError('mmx scene_plan_v2 invalid: ' + '; '.join(v2_validation['errors']))
            compiled_plan = compile_scene_plan_v2_to_legacy(rewritten_scene_plan_v2)
            compiled_validation = validate_scene_plan(compiled_plan)
            save_json(pipeline_dir / 'narration_review.json', compiled_validation.get('narrativeValidation', {}))
            if compiled_validation['errors']:
                raise RuntimeError('compiled scene_plan invalid: ' + '; '.join(compiled_validation['errors']))
            plan = attach_planner_metadata(
                compiled_plan,
                planner_type='mmx_editorial',
                model=args.mmx_model,
                stage='editorial_primary',
                implementation_status='implemented',
                warnings=v2_validation['warnings'] + compiled_validation['warnings'],
            )
        except Exception as exc:
            fallback_reason = str(exc)
            try:
                bundle = build_generic_editorial_bundle(pipeline_dir, video_input)
                if bundle['v2_validation']['errors']:
                    raise RuntimeError('generic fallback scene_plan_v2 invalid: ' + '; '.join(bundle['v2_validation']['errors']))
                if bundle['scene_validation']['errors']:
                    raise RuntimeError('compiled fallback scene_plan invalid: ' + '; '.join(bundle['scene_validation']['errors']))
                plan = attach_planner_metadata(
                    bundle['scene_plan'],
                    planner_type='heuristic_editorial_fallback',
                    model=None,
                    stage='fallback',
                    implementation_status='implemented',
                    fallback_reason=fallback_reason,
                    warnings=bundle['v2_validation']['warnings'] + bundle['scene_validation']['warnings'],
                )
            except Exception as exc2:
                plan = build_heuristic_plan(video_input)
                plan['planner'] = build_planner_metadata(
                    'heuristic_fallback',
                    model=None,
                    stage='fallback',
                    implementation_status='stable',
                    fallback_reason=f'{fallback_reason}; generic editorial fallback failed: {exc2}',
                    intermediate_artifacts=list(EDITORIAL_INTERMEDIATE_ARTIFACTS),
                )
    else:
        plan = build_heuristic_plan(video_input)

    save_json(pipeline_dir / 'scene_plan.json', plan)
    print(pipeline_dir / 'scene_plan.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
