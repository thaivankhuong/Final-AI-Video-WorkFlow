from __future__ import annotations

from typing import Any

from .constants import (
    ALLOWED_VISUAL_PLAN_TYPES,
    AUDIO_POLICY_REQUIRED_FIELDS,
    CAPTION_PLAN_REQUIRED_FIELDS,
    DURATION_RULES,
    LEGACY_SCENE_PLAN_REQUIRED_FIELDS,
    SCENE_COUNT_RULES,
    SCENE_PLAN_V2_REQUIRED_FIELDS,
    SCENE_PLAN_V2_SCENE_REQUIRED_FIELDS,
    VISUAL_PLAN_REQUIRED_FIELDS,
)
from .narration_validator import validate_narrative_plan

ALLOWED_BEAT_TYPES = {'hook', 'setup', 'escalation', 'evidence', 'contradiction', 'twist', 'implication', 'payoff', 'ending'}


def _narrative_summary_messages(narrative_validation: dict[str, Any]) -> list[str]:
    summary = narrative_validation.get('summary', {}) if isinstance(narrative_validation, dict) else {}
    error_count = int(summary.get('errorCount', 0) or 0)
    warning_count = int(summary.get('warningCount', 0) or 0)
    score = int(narrative_validation.get('score', 0) or 0) if isinstance(narrative_validation, dict) else 0
    messages = [f'narrative validator score={score} errors={error_count} warnings={warning_count}']
    for issue in (narrative_validation.get('errors', [])[:3] + narrative_validation.get('warnings', [])[:3]):
        scene_label = issue.get('sceneId') or issue.get('scope', 'global')
        messages.append(f"narrative {issue.get('ruleId')}: {scene_label} - {issue.get('message')}")
    return messages


def validate_scene_count(scenes: list[dict[str, Any]]) -> list[str]:
    count = len(scenes)
    if count < SCENE_COUNT_RULES['minScenes'] or count > SCENE_COUNT_RULES['maxScenes']:
        return [f'scene count must be between {SCENE_COUNT_RULES["minScenes"]} and {SCENE_COUNT_RULES["maxScenes"]}; got {count}']
    return []


def validate_scene_durations(scenes: list[dict[str, Any]]) -> list[str]:
    errors = []
    for index, scene in enumerate(scenes, start=1):
        duration = int(scene.get('duration', {}).get('estimatedDurationMs', 0) or 0)
        if index == 1 and duration > DURATION_RULES['hookMaxMs']:
            errors.append(f'first scene duration exceeds hook max: {duration}')
        if duration > DURATION_RULES['hardSceneMaxMs']:
            errors.append(f"scene {scene.get('sceneId')} duration exceeds hard max: {duration}")
        if duration <= 0:
            errors.append(f"scene {scene.get('sceneId')} estimated duration must be positive")
    return errors


def validate_caption_compat(scenes: list[dict[str, Any]]) -> list[str]:
    errors = []
    for scene in scenes:
        caption = scene.get('captionPlan', {})
        missing = [field for field in CAPTION_PLAN_REQUIRED_FIELDS if field not in caption]
        if missing:
            errors.append(f"scene {scene.get('sceneId')} captionPlan missing fields: {', '.join(missing)}")
        if caption.get('maxWordsPerLine') != 6:
            errors.append(f"scene {scene.get('sceneId')} captionPlan.maxWordsPerLine must be 6")
        if caption.get('maxLines') != 2:
            errors.append(f"scene {scene.get('sceneId')} captionPlan.maxLines must be 2")
    return errors


def validate_visual_type_compat(scenes: list[dict[str, Any]]) -> list[str]:
    errors = []
    for scene in scenes:
        visual = scene.get('visualPlan', {})
        missing = [field for field in VISUAL_PLAN_REQUIRED_FIELDS if field not in visual]
        if missing:
            errors.append(f"scene {scene.get('sceneId')} visualPlan missing fields: {', '.join(missing)}")
        if visual.get('type') not in ALLOWED_VISUAL_PLAN_TYPES:
            errors.append(f"scene {scene.get('sceneId')} visualPlan.type not allowed: {visual.get('type')}")
    return errors


def validate_audio_policy_compat(scenes: list[dict[str, Any]]) -> list[str]:
    errors = []
    for scene in scenes:
        policy = scene.get('audioPolicy', {})
        missing = [field for field in AUDIO_POLICY_REQUIRED_FIELDS if field not in policy]
        if missing:
            errors.append(f"scene {scene.get('sceneId')} audioPolicy missing fields: {', '.join(missing)}")
    return errors


def validate_fact_source(scenes: list[dict[str, Any]]) -> list[str]:
    errors = []
    for scene in scenes:
        fact_source = scene.get('factSource', {})
        claim_ids = fact_source.get('claimIds') or []
        if not claim_ids:
            errors.append(f"scene {scene.get('sceneId')} factSource.claimIds must not be empty")
        if not fact_source.get('articleUrl'):
            errors.append(f"scene {scene.get('sceneId')} factSource.articleUrl is required")
    return errors


def validate_legacy_required_fields(scenes: list[dict[str, Any]]) -> list[str]:
    errors = []
    for scene in scenes:
        missing = [field for field in LEGACY_SCENE_PLAN_REQUIRED_FIELDS if field not in scene]
        if missing:
            errors.append(f"scene {scene.get('sceneId')} missing legacy fields: {', '.join(missing)}")
        if not str(scene.get('spokenText', '')).strip():
            errors.append(f"scene {scene.get('sceneId')} spokenText must not be empty")
        if not str(scene.get('screenText', '')).strip():
            errors.append(f"scene {scene.get('sceneId')} screenText must not be empty")
    return errors


def validate_scene_plan_v2_shape(plan: dict[str, Any]) -> list[str]:
    errors = []
    missing_top = [field for field in SCENE_PLAN_V2_REQUIRED_FIELDS if field not in plan]
    if missing_top:
        errors.append('scene_plan_v2 missing top-level fields: ' + ', '.join(missing_top))
        return errors
    story_arc = plan.get('storyArc', {})
    if not isinstance(story_arc, dict):
        errors.append('storyArc must be an object')
    else:
        for field in ('headline', 'sceneCount', 'arcBeats'):
            if field not in story_arc:
                errors.append(f'storyArc missing field: {field}')
    scenes = plan.get('scenes', [])
    for scene in scenes:
        missing = [field for field in SCENE_PLAN_V2_SCENE_REQUIRED_FIELDS if field not in scene]
        if missing:
            errors.append(f"scene {scene.get('sceneId')} missing scene_plan_v2 fields: {', '.join(missing)}")
        beat_type = scene.get('beatType')
        if beat_type not in ALLOWED_BEAT_TYPES:
            errors.append(f"scene {scene.get('sceneId')} invalid beatType: {beat_type}")
        alt = scene.get('altHeadlineOptions') or []
        if not isinstance(alt, list) or len(alt) < 1:
            errors.append(f"scene {scene.get('sceneId')} altHeadlineOptions must be a non-empty list")
    return errors


def validate_soft_warnings(scenes: list[dict[str, Any]]) -> list[str]:
    warnings = []
    for scene in scenes:
        spoken = str(scene.get('spokenText', '')).strip()
        screen_lines = str(scene.get('screenText', '')).split('\n')
        if len(screen_lines) > 2:
            warnings.append(f"scene {scene.get('sceneId')} headline has more than 2 lines")
        if any(len(line.split()) > 6 for line in screen_lines if line.strip()):
            warnings.append(f"scene {scene.get('sceneId')} headline line may be too long")
        if len(spoken.split()) > 32:
            warnings.append(f"scene {scene.get('sceneId')} spokenText may still be too prose-heavy")
        if scene.get('sceneType') == 'hook' and not screen_lines[0].strip().endswith('?') and 'question' in spoken.lower():
            warnings.append(f"scene {scene.get('sceneId')} hook may not feel punchy enough")
    return warnings


def validate_scene_plan_v2(plan: dict[str, Any]) -> dict[str, list[str]]:
    scenes = plan.get('scenes', []) if isinstance(plan, dict) else []
    errors = []
    errors.extend(validate_scene_plan_v2_shape(plan))
    errors.extend(validate_scene_count(scenes))
    errors.extend(validate_scene_durations(scenes))
    errors.extend(validate_caption_compat(scenes))
    errors.extend(validate_visual_type_compat(scenes))
    errors.extend(validate_audio_policy_compat(scenes))
    errors.extend(validate_fact_source(scenes))
    warnings = validate_soft_warnings(scenes)
    narrative_validation = validate_narrative_plan(plan)
    warnings.extend(_narrative_summary_messages(narrative_validation))
    return {'errors': errors, 'warnings': warnings, 'narrativeValidation': narrative_validation}


def validate_scene_plan(plan: dict[str, Any]) -> dict[str, list[str]]:
    scenes = plan.get('scenes', []) if isinstance(plan, dict) else []
    errors = []
    errors.extend(validate_scene_count(scenes))
    errors.extend(validate_scene_durations(scenes))
    errors.extend(validate_legacy_required_fields(scenes))
    errors.extend(validate_caption_compat(scenes))
    errors.extend(validate_visual_type_compat(scenes))
    errors.extend(validate_audio_policy_compat(scenes))
    errors.extend(validate_fact_source(scenes))
    warnings = validate_soft_warnings(scenes)
    narrative_validation = validate_narrative_plan(plan)
    warnings.extend(_narrative_summary_messages(narrative_validation))
    return {'errors': errors, 'warnings': warnings, 'narrativeValidation': narrative_validation}
