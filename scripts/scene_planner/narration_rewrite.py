from __future__ import annotations

import copy
import re
from typing import Any

from .narration_validator import SOFT_BLACKLIST_PREFIXES, TRAILING_FRAGMENT_RE, validate_narrative_plan

MULTISPACE_RE = re.compile(r'\s+')
LEADING_CONNECTOR_RE = re.compile(r'^(?:nhưng|và|đồng thời|vì thế|vì vậy|quan trọng hơn|cụ thể|đáng chú ý là)\s+', re.IGNORECASE)
DUPLICATE_CONNECTOR_RE = re.compile(
    r'\b(nhưng|vì thế|vì vậy|quan trọng hơn|đáng chú ý hơn là|đáng chú ý là)\s+\1\b',
    re.IGNORECASE,
)
TRAILING_GARBAGE_RE = re.compile(r'(?:,\s*)?(đồng thời và đây|thậm|tạm dịch)\s*[.?!]*$', re.IGNORECASE)
SLUG_RE = re.compile(r'^[,:;\-\s]+')
SENTENCE_END_RE = re.compile(r'[.?!]+$')

REPLACEMENT_PREFIXES = {
    'setup': '',
    'news': '',
    'escalation': 'Nhưng áp lực bắt đầu tăng khi',
    'evidence': 'Đáng chú ý hơn là',
    'explain': 'Đáng chú ý hơn là',
    'contradiction': 'Nhưng vấn đề nằm ở chỗ',
    'important': 'Nhưng vấn đề nằm ở chỗ',
    'twist': 'Quan trọng hơn',
    'implication': 'Vì thế',
    'payoff': 'Từ đó mới thấy',
    'ending': 'Cuối cùng',
    'summary': 'Cuối cùng',
}


def _normalize_text(text: str) -> str:
    return MULTISPACE_RE.sub(' ', (text or '').replace('\n', ' ').strip())


def _ensure_sentence(text: str, ending: str = '.') -> str:
    normalized = SENTENCE_END_RE.sub('', _normalize_text(text)).strip(' ,;:-')
    if not normalized:
        return ''
    return normalized + ending


def _strip_boilerplate_prefix(text: str) -> str:
    cleaned = _normalize_text(text)
    lowered = cleaned.lower()
    changed = True
    while changed and lowered:
        changed = False
        for prefix in SOFT_BLACKLIST_PREFIXES:
            if lowered.startswith(prefix):
                cleaned = cleaned[len(prefix):].strip(' ,:;.-')
                lowered = cleaned.lower()
                changed = True
                break
    return cleaned


def _clean_fragment(text: str) -> str:
    cleaned = _strip_boilerplate_prefix(text)
    cleaned = DUPLICATE_CONNECTOR_RE.sub(lambda match: match.group(1), cleaned)
    cleaned = TRAILING_FRAGMENT_RE.sub('', cleaned)
    cleaned = TRAILING_GARBAGE_RE.sub('', cleaned)
    cleaned = SLUG_RE.sub('', cleaned)
    cleaned = MULTISPACE_RE.sub(' ', cleaned).strip(' ,;:-')
    return cleaned


def _preferred_base_text(scene: dict[str, Any]) -> str:
    spoken = _clean_fragment(str(scene.get('spokenText', '')))
    summary = _clean_fragment(str(scene.get('contentSummary', '')))
    if len(summary.split()) >= max(6, len(spoken.split())):
        return summary
    return spoken or summary


def _remove_leading_connector(text: str) -> str:
    return LEADING_CONNECTOR_RE.sub('', text).strip(' ,;:-')


def _choose_transition(scene: dict[str, Any], previous_scene: dict[str, Any] | None) -> str:
    scene_type = str(scene.get('beatType') or scene.get('sceneType') or '').lower()
    if previous_scene is None:
        return ''
    return REPLACEMENT_PREFIXES.get(scene_type, '')


def _rewrite_scene_spoken_text(scene: dict[str, Any], previous_scene: dict[str, Any] | None) -> str:
    base_text = _preferred_base_text(scene)
    if not base_text:
        return _normalize_text(str(scene.get('spokenText', '')))

    beat_type = str(scene.get('beatType') or scene.get('sceneType') or '').lower()
    transition = _choose_transition(scene, previous_scene)
    question_like = str(scene.get('sceneType') or '').lower() == 'hook' or beat_type == 'hook'

    if transition:
        base_text = _remove_leading_connector(base_text)
        rewritten = f'{transition} {base_text.lower()}' if base_text else transition
    else:
        rewritten = base_text

    rewritten = _clean_fragment(rewritten)
    if question_like and '?' in str(scene.get('spokenText', '')):
        return _ensure_sentence(rewritten, '?')
    return _ensure_sentence(rewritten)


def _update_content_summary(scene: dict[str, Any], spoken_text: str) -> str:
    summary = _clean_fragment(str(scene.get('contentSummary', '')))
    if not summary:
        return spoken_text
    if len(summary.split()) < 6:
        return spoken_text
    return _ensure_sentence(summary)


def rewrite_scene_plan_v2(scene_plan_v2: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    rewritten = copy.deepcopy(scene_plan_v2)
    scenes = rewritten.get('scenes', []) if isinstance(rewritten, dict) else []

    before_validation = validate_narrative_plan(rewritten)
    changed_scenes: list[str] = []
    previous_scene: dict[str, Any] | None = None

    for scene in scenes:
        original_spoken = _normalize_text(str(scene.get('spokenText', '')))
        new_spoken = _rewrite_scene_spoken_text(scene, previous_scene)
        if new_spoken and new_spoken != original_spoken:
            scene['spokenText'] = new_spoken
            changed_scenes.append(str(scene.get('sceneId', 'unknown')))
        scene['contentSummary'] = _update_content_summary(scene, scene.get('spokenText', ''))
        previous_scene = scene

    after_validation = validate_narrative_plan(rewritten)
    report = {
        'before': before_validation,
        'after': after_validation,
        'changedScenes': changed_scenes,
    }
    return rewritten, report