from __future__ import annotations

from math import floor
from typing import Any

from scene_planner.page_plan import (
    FALLBACK_MEDIA_STRATEGY_BY_PAGE_TYPE,
    FALLBACK_TRANSITION_HINT_BY_PAGE_TYPE,
    TEXT_LIMITS,
    build_page_from_scene,
)
from scene_planner.page_plan_validate import normalize_page_plan


def _truncate_text(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    if limit <= 1:
        return text[:limit]
    return text[: limit - 1].rstrip() + '…'


def _scene_map(scene_plan: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {scene['sceneId']: scene for scene in scene_plan.get('scenes', [])}


def _tts_map(tts_manifest: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {item['sceneId']: item for item in tts_manifest.get('scenes', [])}


def _caption_map(caption_timeline: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    if not caption_timeline:
        return {}
    return {item['sceneId']: item for item in caption_timeline.get('scenes', [])}


def _audio_map(selected_audio_plan: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    if not selected_audio_plan:
        return {}
    return {item['sceneId']: item for item in selected_audio_plan.get('sceneSelections', [])}


def _safe_caption_mode(page: dict[str, Any], caption_info: dict[str, Any] | None) -> str:
    if isinstance(page.get('captionMode'), str) and page.get('captionMode', '').strip():
        return str(page['captionMode']).strip()
    if caption_info and caption_info.get('mode'):
        return str(caption_info['mode'])
    return 'phrase_v1'


def _normalize_page_payload(page: dict[str, Any], scene: dict[str, Any], caption_info: dict[str, Any] | None) -> dict[str, Any]:
    quote_text = str(page.get('quoteText') or page.get('quote') or '').strip()
    headline = _truncate_text(str(page.get('headline') or scene.get('screenText') or '').strip(), TEXT_LIMITS['headline'])
    subheadline = _truncate_text(str(page.get('subheadline') or scene.get('spokenText') or '').strip(), TEXT_LIMITS['subheadline'])
    supporting_points = [
        _truncate_text(str(item).strip(), TEXT_LIMITS['bullet'])
        for item in page.get('supportingPoints', [])
        if str(item).strip()
    ][:4]
    visual_emphasis = [
        _truncate_text(str(item).strip(), TEXT_LIMITS['visualEmphasis'])
        for item in page.get('visualEmphasis', [])
        if str(item).strip()
    ][:3]
    return {
        'headline': headline,
        'subheadline': subheadline,
        'supportingPoints': supporting_points,
        'keyStat': str(page.get('keyStat') or '').strip(),
        'quoteText': _truncate_text(quote_text, TEXT_LIMITS['quote']),
        'visualEmphasis': visual_emphasis,
        'captionMode': _safe_caption_mode(page, caption_info),
    }


def _build_page_beats(page_duration_ms: int, motion_energy: str) -> dict[str, dict[str, int]]:
    activation = max(120, min(500, floor(page_duration_ms * 0.12)))
    primary = max(220, min(900, floor(page_duration_ms * 0.28)))
    support = max(160, min(700, floor(page_duration_ms * 0.20)))
    meaning = max(180, min(850, floor(page_duration_ms * 0.22)))
    exit_prep = max(140, min(600, floor(page_duration_ms * 0.18)))

    if motion_energy == 'low':
        activation = max(160, activation)
        exit_prep = max(200, exit_prep)
    elif motion_energy == 'high':
        activation = max(120, floor(activation * 0.8))
        primary = max(180, floor(primary * 0.9))

    a_start = 0
    a_end = min(page_duration_ms, activation)
    p_start = a_end
    p_end = min(page_duration_ms, p_start + primary)
    s_start = p_end
    s_end = min(page_duration_ms, s_start + support)
    m_start = s_end
    exit_start = max(m_start, page_duration_ms - exit_prep)
    m_end = exit_start
    e_start = exit_start
    e_end = page_duration_ms

    return {
        'activation': {'startOffsetMs': a_start, 'endOffsetMs': a_end},
        'primaryReveal': {'startOffsetMs': p_start, 'endOffsetMs': p_end},
        'supportBeat': {'startOffsetMs': s_start, 'endOffsetMs': s_end},
        'meaningBeat': {'startOffsetMs': m_start, 'endOffsetMs': m_end},
        'exitPrep': {'startOffsetMs': e_start, 'endOffsetMs': e_end},
    }


def _build_transition(page: dict[str, Any], page_duration_ms: int) -> dict[str, Any]:
    hint = str(page.get('transitionHint') or FALLBACK_TRANSITION_HINT_BY_PAGE_TYPE.get(page.get('pageType'), 'signal_wipe')).strip()
    preset_by_hint = {
        'signal_cut': 'overlay_flash',
        'signal_wipe': 'wipe',
        'match_cut': 'slide',
        'hold_then_punch': 'fade',
        'timeline_sweep': 'wipe',
    }
    duration = max(120, min(420, floor(page_duration_ms * 0.12)))
    return {
        'hint': hint,
        'preset': preset_by_hint.get(hint, 'fade'),
        'durationMs': duration,
        'startOffsetMs': max(0, page_duration_ms - duration),
    }


def _build_caption_groups(page: dict[str, Any], caption_info: dict[str, Any] | None, page_start: int, page_duration_ms: int) -> list[dict[str, Any]]:
    if not caption_info:
        return []
    phrase_count = int(caption_info.get('phraseCount') or 0)
    if phrase_count <= 0:
        return []
    group_duration = max(1, floor(page_duration_ms / phrase_count))
    groups = []
    cursor = page_start
    for index in range(phrase_count):
        if index == phrase_count - 1:
            duration = page_start + page_duration_ms - cursor
        else:
            duration = group_duration
        groups.append({
            'groupId': f"{page['pageId']}_caption_{index + 1:02d}",
            'sceneId': page['sourceSceneId'],
            'captionFile': caption_info.get('captionFile'),
            'subtitleFile': caption_info.get('subtitleFile'),
            'mode': caption_info.get('mode', 'phrase_v1'),
            'phraseIndex': index,
            'startMs': cursor,
            'durationMs': max(1, duration),
        })
        cursor += duration
    return groups


def _build_audio_cues(page: dict[str, Any], audio_info: dict[str, Any] | None, page_start: int, beats: dict[str, dict[str, int]]) -> list[dict[str, Any]]:
    cues: list[dict[str, Any]] = []
    if not audio_info:
        return cues
    for index, item in enumerate(audio_info.get('resolvedPlacements', {}).get('highlightSfx', []), start=1):
        cues.append({
            'cueId': f"{page['pageId']}_sfx_{index:02d}",
            'type': 'semantic_sfx',
            'assetId': item.get('assetId'),
            'file': item.get('file'),
            'atMs': page_start + int(item.get('atSceneOffsetMs') or beats['primaryReveal']['startOffsetMs']),
            'volumeDb': item.get('volumeDb', -16),
            'reason': item.get('reason', 'scene emphasis'),
        })
    for index, item in enumerate(audio_info.get('resolvedPlacements', {}).get('ambience', []), start=1):
        cues.append({
            'cueId': f"{page['pageId']}_ambience_{index:02d}",
            'type': 'ambience',
            'assetId': item.get('assetId'),
            'file': item.get('file'),
            'atMs': page_start,
            'volumeDb': item.get('volumeDb', -30),
            'reason': 'scene ambience',
        })
    return cues


def _allocate_page_durations(scene_pages: list[dict[str, Any]], voice_duration_ms: int) -> list[int]:
    if not scene_pages:
        return []
    if len(scene_pages) == 1:
        return [max(1, voice_duration_ms)]

    weights = []
    for page in scene_pages:
        weight = float(page.get('timingWeight') or 1.0)
        hint = int(page.get('durationHintMs') or voice_duration_ms or 1)
        weights.append(max(0.1, weight) * max(1, hint))
    total_weight = sum(weights) or len(scene_pages)

    assigned: list[int] = []
    remaining = max(1, voice_duration_ms)
    for index, weight in enumerate(weights):
        remaining_pages = len(weights) - index
        if index == len(weights) - 1:
            duration = remaining
        else:
            raw = floor(voice_duration_ms * (weight / total_weight))
            min_reserved = remaining_pages - 1
            duration = max(1, min(remaining - min_reserved, raw))
        assigned.append(duration)
        remaining -= duration
    return assigned


def compile_render_plan(
    scene_plan: dict[str, Any],
    page_plan: dict[str, Any],
    tts_manifest: dict[str, Any],
    caption_timeline: dict[str, Any] | None = None,
    selected_audio_plan: dict[str, Any] | None = None,
    *,
    initialOffsetMs: int = 1500,
    endingPadMs: int = 1000,
) -> dict[str, Any]:
    scenes_by_id = _scene_map(scene_plan)
    tts_by_scene = _tts_map(tts_manifest)
    captions_by_scene = _caption_map(caption_timeline)
    audio_by_scene = _audio_map(selected_audio_plan)
    normalized_page_plan = normalize_page_plan(page_plan)

    pages_by_scene: dict[str, list[dict[str, Any]]] = {}
    for page in normalized_page_plan.get('pages', []):
        pages_by_scene.setdefault(page['sourceSceneId'], []).append(page)

    current_ms = initialOffsetMs
    resolved_scenes: list[dict[str, Any]] = []
    resolved_pages: list[dict[str, Any]] = []

    for scene in scene_plan.get('scenes', []):
        scene_id = scene['sceneId']
        tts = tts_by_scene.get(scene_id, {})
        voice_duration = int(tts.get('durationMs') or scene.get('duration', {}).get('estimatedDurationMs') or 0)
        voice_duration = max(1, voice_duration)
        pause_after_ms = int(scene.get('duration', {}).get('pauseAfterMs') or 0)
        scene_start = current_ms
        scene_end = scene_start + voice_duration + pause_after_ms
        scene_pages = pages_by_scene.get(scene_id) or [build_page_from_scene(scene, voice_duration)]
        assigned_durations = _allocate_page_durations(scene_pages, voice_duration)
        caption_info = captions_by_scene.get(scene_id)
        audio_info = audio_by_scene.get(scene_id)

        page_cursor = scene_start
        resolved_scene_pages = []
        for page, page_duration in zip(scene_pages, assigned_durations):
            normalized_text = _normalize_page_payload(page, scenes_by_id[scene_id], caption_info)
            beats = _build_page_beats(page_duration, str(page.get('motionEnergy') or 'medium'))
            transition = _build_transition(page, page_duration)
            media_strategy = page.get('mediaStrategy') or FALLBACK_MEDIA_STRATEGY_BY_PAGE_TYPE.get(page.get('pageType'), 'icon_stack')
            caption_groups = _build_caption_groups(page, caption_info, page_cursor, page_duration)
            audio_cues = _build_audio_cues(page, audio_info, page_cursor, beats)
            resolved_page = {
                'pageId': page['pageId'],
                'sourceSceneId': scene_id,
                'pageType': page['pageType'],
                'startMs': page_cursor,
                'durationMs': page_duration,
                'endMs': page_cursor + page_duration,
                'durationHintMs': int(page.get('durationHintMs') or page_duration),
                'timingWeight': float(page.get('timingWeight') or 1.0),
                'narrativeRole': page.get('narrativeRole'),
                'motionEnergy': page.get('motionEnergy', 'medium'),
                'transitionHint': page.get('transitionHint'),
                'transition': transition,
                'beats': beats,
                'normalizedText': normalized_text,
                'captionGroups': caption_groups,
                'audioCues': audio_cues,
                'mediaStrategy': media_strategy,
                'mediaAsset': {
                    'mode': media_strategy,
                    'resolved': 'pending',
                },
                'factSourceRefs': page.get('factSourceRefs', []),
                'theme': {
                    'backgroundStyle': f"theme_{page['pageType']}",
                    'motionPreset': str(page.get('motionEnergy') or 'medium'),
                },
            }
            resolved_scene_pages.append(resolved_page)
            resolved_pages.append(resolved_page)
            page_cursor += page_duration

        resolved_scenes.append({
            'sceneId': scene_id,
            'sceneType': scene.get('sceneType'),
            'startMs': scene_start,
            'endMs': scene_end,
            'voiceDurationMs': voice_duration,
            'pauseAfterMs': pause_after_ms,
            'pageCount': len(resolved_scene_pages),
            'pages': resolved_scene_pages,
        })
        current_ms = scene_end

    return {
        'version': 2,
        'video': {
            'totalDurationMs': current_ms + endingPadMs,
            'initialOffsetMs': initialOffsetMs,
            'endingPadMs': endingPadMs,
        },
        'scenes': resolved_scenes,
        'pages': resolved_pages,
    }
