from __future__ import annotations

import re
from collections import Counter
from typing import Any

WORD_RE = re.compile(r"[\wÀ-ỹ']+", re.UNICODE)
MULTISPACE_RE = re.compile(r'\s+')
TRAILING_FRAGMENT_RE = re.compile(
    r'(?:,\s*)?(thì|là|đã|đang|sẽ|xoay quanh|ở đây|nằm ở đây|đó là)\s*[?.:;,-]*$',
    re.IGNORECASE,
)
BROKEN_RELATIVE_RE = re.compile(r'(mà|khi|nếu|để|vì)\s+[^.?!]{0,40}$', re.IGNORECASE)

SOFT_BLACKLIST_PREFIXES = (
    'bối cảnh của câu chuyện nằm ở đây',
    'chi tiết cụ thể được đưa ra là',
    'cú xoay của câu chuyện là',
    'điều này đáng nói vì',
    'điểm chốt cuối cùng là',
    'câu hỏi mở màn là thế này',
)

HARD_BLACKLIST_PATTERNS = (
    re.compile(r',\s*thì\?\s*$', re.IGNORECASE),
    re.compile(r'\bđã\.\s*$', re.IGNORECASE),
)

TRANSITIONAL_OPENERS = (
    'nhưng',
    'tuy nhiên',
    'đồng thời',
    'trong khi đó',
    'quan trọng hơn',
    'vì thế',
    'vì vậy',
    'ngoài ra',
    'cũng vì vậy',
    'đáng chú ý là',
)

BEAT_ORDER = {
    'hook': 1,
    'setup': 2,
    'news': 2,
    'escalation': 3,
    'evidence': 4,
    'explain': 4,
    'contradiction': 5,
    'twist': 6,
    'important': 6,
    'implication': 7,
    'payoff': 8,
    'ending': 9,
    'summary': 9,
}

STOPWORDS = {
    'và', 'là', 'của', 'với', 'trong', 'cho', 'có', 'nhưng', 'một', 'những', 'được', 'đang', 'đã', 'sẽ',
    'vì', 'thì', 'này', 'kia', 'đó', 'ở', 'từ', 'về', 'khi', 'nếu', 'hay', 'lại', 'ra', 'vào', 'trên', 'dưới',
    'the', 'a', 'an', 'to', 'of', 'in', 'on', 'is', 'are', 'be',
}


def _normalize_text(text: str) -> str:
    return MULTISPACE_RE.sub(' ', (text or '').replace('\n', ' ').strip())


def _normalize_lower(text: str) -> str:
    return _normalize_text(text).lower()


def _tokens(text: str) -> list[str]:
    return [token.lower() for token in WORD_RE.findall(_normalize_text(text))]


def _content_tokens(text: str) -> set[str]:
    return {token for token in _tokens(text) if token not in STOPWORDS and len(token) > 1}


def _jaccard_similarity(left: str, right: str) -> float:
    a = _content_tokens(left)
    b = _content_tokens(right)
    if not a or not b:
        return 0.0
    return len(a & b) / max(1, len(a | b))


def _starts_with_prefix(text: str) -> str | None:
    lowered = _normalize_lower(text)
    for prefix in SOFT_BLACKLIST_PREFIXES:
        if lowered.startswith(prefix):
            return prefix
    return None


def _first_tokens(text: str, count: int = 4) -> str:
    words = _tokens(text)
    return ' '.join(words[:count])


def _make_issue(
    *,
    rule_id: str,
    severity: str,
    message: str,
    scope: str,
    scene_id: str | None = None,
    next_scene_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        'ruleId': rule_id,
        'severity': severity,
        'scope': scope,
        'message': message,
    }
    if scene_id:
        payload['sceneId'] = scene_id
    if next_scene_id:
        payload['nextSceneId'] = next_scene_id
    if details:
        payload['details'] = details
    return payload


def _beat_type(scene: dict[str, Any]) -> str:
    return str(scene.get('beatType') or scene.get('sceneType') or '').strip().lower()


def _sentence_count(text: str) -> int:
    chunks = [chunk.strip() for chunk in re.split(r'[.!?]+', _normalize_text(text)) if chunk.strip()]
    return len(chunks)


def _validate_scene(scene: dict[str, Any]) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    scene_id = str(scene.get('sceneId') or 'unknown')
    spoken = _normalize_text(str(scene.get('spokenText', '')))
    screen = _normalize_text(str(scene.get('screenText', '')))
    beat_type = _beat_type(scene)
    word_count = len(_tokens(spoken))

    if not spoken:
        issues.append(_make_issue(
            rule_id='sentence.empty',
            severity='error',
            message='spokenText is empty.',
            scope='scene',
            scene_id=scene_id,
        ))
        return issues

    for pattern in HARD_BLACKLIST_PATTERNS:
        if pattern.search(spoken):
            issues.append(_make_issue(
                rule_id='sentence.trailing-fragment',
                severity='error',
                message='spokenText ends with a hard-blacklisted trailing fragment.',
                scope='scene',
                scene_id=scene_id,
                details={'spokenText': spoken},
            ))
            break

    if TRAILING_FRAGMENT_RE.search(spoken):
        issues.append(_make_issue(
            rule_id='sentence.trailing-fragment',
            severity='error',
            message='spokenText appears to end in a hanging fragment.',
            scope='scene',
            scene_id=scene_id,
            details={'spokenText': spoken},
        ))

    if BROKEN_RELATIVE_RE.search(spoken) and not spoken.endswith(('.', '!', '?')):
        issues.append(_make_issue(
            rule_id='sentence.incomplete',
            severity='error',
            message='spokenText may cut off before completing the main clause.',
            scope='scene',
            scene_id=scene_id,
            details={'spokenText': spoken},
        ))

    if word_count < 5:
        issues.append(_make_issue(
            rule_id='duration.too-short',
            severity='warning',
            message='spokenText may be too short to sound natural as narration.',
            scope='scene',
            scene_id=scene_id,
            details={'wordCount': word_count},
        ))
    elif word_count > 28:
        issues.append(_make_issue(
            rule_id='duration.readability-mismatch',
            severity='warning',
            message='spokenText may be too dense for natural TTS delivery in one beat.',
            scope='scene',
            scene_id=scene_id,
            details={'wordCount': word_count},
        ))

    if _sentence_count(spoken) > 2:
        issues.append(_make_issue(
            rule_id='sentence.too-many-clauses',
            severity='warning',
            message='spokenText contains more than two sentence chunks.',
            scope='scene',
            scene_id=scene_id,
        ))

    prefix = _starts_with_prefix(spoken)
    if prefix:
        issues.append(_make_issue(
            rule_id='template.boilerplate-prefix',
            severity='warning',
            message='spokenText starts with a boilerplate beat label instead of natural narration.',
            scope='scene',
            scene_id=scene_id,
            details={'prefix': prefix},
        ))

    divergence = _jaccard_similarity(spoken, screen)
    if screen and divergence >= 0.72:
        issues.append(_make_issue(
            rule_id='spoken.screen-too-similar',
            severity='warning',
            message='spokenText is too similar to screenText and may not add narration value.',
            scope='scene',
            scene_id=scene_id,
            details={'similarity': round(divergence, 3)},
        ))

    if beat_type == 'hook':
        if not (spoken.endswith('?') or any(token in _normalize_lower(spoken) for token in ('vì sao', 'điều gì', 'câu hỏi', 'liệu'))):
            issues.append(_make_issue(
                rule_id='beat.hook-low-tension',
                severity='warning',
                message='Hook may not create enough curiosity or tension in audio-only mode.',
                scope='scene',
                scene_id=scene_id,
            ))
    if beat_type in {'ending', 'payoff', 'summary'} and spoken.endswith('?'):
        issues.append(_make_issue(
            rule_id='beat.ending-no-payoff',
            severity='warning',
            message='Ending/payoff should usually land a point, not end as an open question.',
            scope='scene',
            scene_id=scene_id,
        ))
    if beat_type in {'evidence', 'explain'} and prefix == 'chi tiết cụ thể được đưa ra là':
        issues.append(_make_issue(
            rule_id='beat.evidence-template-heavy',
            severity='warning',
            message='Evidence/explain beat still sounds template-heavy instead of spoken-natural.',
            scope='scene',
            scene_id=scene_id,
        ))

    return issues


def _validate_adjacency(current_scene: dict[str, Any], next_scene: dict[str, Any]) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    scene_id = str(current_scene.get('sceneId') or 'unknown')
    next_scene_id = str(next_scene.get('sceneId') or 'unknown')
    current_spoken = _normalize_text(str(current_scene.get('spokenText', '')))
    next_spoken = _normalize_text(str(next_scene.get('spokenText', '')))
    overlap = _jaccard_similarity(current_spoken, next_spoken)

    if overlap >= 0.74:
        issues.append(_make_issue(
            rule_id='continuity.adjacent-overlap',
            severity='warning',
            message='Adjacent scenes reuse too much of the same idea in narration.',
            scope='adjacent',
            scene_id=scene_id,
            next_scene_id=next_scene_id,
            details={'similarity': round(overlap, 3)},
        ))

    next_lower = _normalize_lower(next_spoken)
    if scene_id != 'scene_001' and any(next_lower.startswith(prefix) for prefix in SOFT_BLACKLIST_PREFIXES[:5]):
        issues.append(_make_issue(
            rule_id='continuity.adjacent-reset',
            severity='warning',
            message='Next scene sounds like it resets the story instead of continuing it.',
            scope='adjacent',
            scene_id=scene_id,
            next_scene_id=next_scene_id,
        ))

    current_order = BEAT_ORDER.get(_beat_type(current_scene), 0)
    next_order = BEAT_ORDER.get(_beat_type(next_scene), 0)
    if current_order and next_order and next_order + 2 < current_order:
        issues.append(_make_issue(
            rule_id='continuity.beat-regression',
            severity='warning',
            message='Beat progression appears to jump backward in the story arc.',
            scope='adjacent',
            scene_id=scene_id,
            next_scene_id=next_scene_id,
            details={'currentBeat': _beat_type(current_scene), 'nextBeat': _beat_type(next_scene)},
        ))

    if not any(next_lower.startswith(opener) for opener in TRANSITIONAL_OPENERS) and overlap < 0.08 and next_order >= current_order and next_order > 2:
        issues.append(_make_issue(
            rule_id='continuity.bridge-weak',
            severity='warning',
            message='Scene transition may be too abrupt in audio-only listening.',
            scope='adjacent',
            scene_id=scene_id,
            next_scene_id=next_scene_id,
        ))

    return issues


def _validate_global(scenes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    spoken_lines = [_normalize_text(str(scene.get('spokenText', ''))) for scene in scenes]
    combined = ' '.join(line for line in spoken_lines if line)
    if not combined:
        return issues

    prefix_counter = Counter()
    for line in spoken_lines:
        prefix = _starts_with_prefix(line)
        if prefix:
            prefix_counter[prefix] += 1

    for prefix, count in prefix_counter.items():
        severity = 'error' if count >= 3 else 'warning'
        issues.append(_make_issue(
            rule_id='template.repetition',
            severity=severity,
            message='Boilerplate narration prefix repeats too often across the story arc.',
            scope='global',
            details={'prefix': prefix, 'count': count},
        ))

    if scenes:
        last_spoken = _normalize_text(str(scenes[-1].get('spokenText', '')))
        if last_spoken.endswith('?'):
            issues.append(_make_issue(
                rule_id='global.audio-arc-no-landing',
                severity='warning',
                message='Final narration does not land cleanly for audio-only listening.',
                scope='global',
            ))

    unique_openers = len({_first_tokens(line) for line in spoken_lines if line})
    if len(spoken_lines) >= 6 and unique_openers <= max(2, len(spoken_lines) // 4):
        issues.append(_make_issue(
            rule_id='global.audio-arc-weak',
            severity='warning',
            message='Narration openings are not varied enough and may feel templated end-to-end.',
            scope='global',
            details={'uniqueOpeners': unique_openers, 'sceneCount': len(spoken_lines)},
        ))

    if not any(any(line.lower().startswith(opener) for opener in TRANSITIONAL_OPENERS) for line in spoken_lines[1:]):
        issues.append(_make_issue(
            rule_id='global.transition-signals-thin',
            severity='warning',
            message='The full narration arc may lack enough explicit transition signals between beats.',
            scope='global',
        ))

    return issues


def validate_narrative_plan(plan: dict[str, Any]) -> dict[str, Any]:
    scenes = plan.get('scenes', []) if isinstance(plan, dict) else []
    scene_checks: list[dict[str, Any]] = []
    adjacency_checks: list[dict[str, Any]] = []
    global_checks: list[dict[str, Any]] = []

    for scene in scenes:
        scene_checks.extend(_validate_scene(scene))

    for current_scene, next_scene in zip(scenes, scenes[1:]):
        adjacency_checks.extend(_validate_adjacency(current_scene, next_scene))

    global_checks.extend(_validate_global(scenes))

    all_issues = scene_checks + adjacency_checks + global_checks
    errors = [issue for issue in all_issues if issue['severity'] == 'error']
    warnings = [issue for issue in all_issues if issue['severity'] == 'warning']
    score = max(0, 100 - len(errors) * 15 - len(warnings) * 4)

    return {
        'ok': not errors,
        'score': score,
        'errors': errors,
        'warnings': warnings,
        'sceneChecks': scene_checks,
        'adjacencyChecks': adjacency_checks,
        'globalChecks': global_checks,
        'summary': {
            'sceneCount': len(scenes),
            'errorCount': len(errors),
            'warningCount': len(warnings),
        },
    }
