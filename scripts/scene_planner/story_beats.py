from __future__ import annotations

from typing import Any

from .constants import BEAT_TYPE_ORDER_BY_SCENE_COUNT, DURATION_RULES, SCENE_COUNT_RULES

EMOTION_BY_BEAT = {
    'hook': 'curiosity',
    'setup': 'clarity',
    'escalation': 'tension',
    'evidence': 'credibility',
    'contradiction': 'shock',
    'twist': 'surprise',
    'implication': 'concern',
    'payoff': 'impact',
    'ending': 'reflection',
}

GOAL_BY_BEAT = {
    'hook': 'Open with the strongest stop-scroll angle.',
    'setup': 'Set up the case or context fast.',
    'escalation': 'Increase the stakes with a sharper question or tension point.',
    'evidence': 'Add a specific fact or supporting detail.',
    'contradiction': 'Expose the central contradiction.',
    'twist': 'Deliver the most surprising reversal.',
    'implication': 'Explain why the contradiction matters.',
    'payoff': 'Land the biggest takeaway with force.',
    'ending': 'Close with the broad implication or memorable takeaway.',
}

BEAT_HINTS = {
    'hook': {'preferred_tags': {'question', 'contrast'}, 'preferred_segments': {1, 2, 3}},
    'setup': {'preferred_tags': {'legal', 'product', 'research'}, 'preferred_segments': {1, 2}},
    'escalation': {'preferred_tags': {'question', 'business', 'safety'}, 'preferred_segments': {2, 3, 4}},
    'evidence': {'preferred_tags': {'specificity', 'legal', 'research', 'product', 'safety'}, 'preferred_segments': {2, 3, 4}},
    'contradiction': {'preferred_tags': {'contrast'}, 'preferred_segments': {3, 4, 5}},
    'twist': {'preferred_tags': {'admission', 'answer', 'contrast'}, 'preferred_segments': {3, 4, 5}},
    'implication': {'preferred_tags': {'consequence', 'business'}, 'preferred_segments': {4, 5}},
    'payoff': {'preferred_tags': {'contrast', 'admission', 'consequence'}, 'preferred_segments': {4, 5}},
    'ending': {'preferred_tags': {'consequence', 'business', 'research', 'product'}, 'preferred_segments': {5}},
}


def determine_target_scene_count(video_input: dict[str, Any], claim_units: dict[str, Any]) -> int:
    word_count = int(video_input.get('narration', {}).get('scriptWordCount', 0) or 0)
    claim_count = len(claim_units.get('claims', []))
    if word_count >= 280 or claim_count >= 10:
        return 10
    if word_count >= 200 or claim_count >= 8:
        return 9
    return 8


def _claim_priority_key(claim: dict[str, Any]) -> tuple[int, int, int, str]:
    source_segments = claim.get('sourceSegmentIndexes') or []
    primary_segment = source_segments[0] if source_segments else 99
    return (primary_segment, -claim.get('score', 0), -len(source_segments), claim['claimId'])


def _claims_in_story_order(claim_units: dict[str, Any]) -> list[dict[str, Any]]:
    return sorted(claim_units.get('claims', []), key=_claim_priority_key)


def _score_claim_for_beat(beat_type: str, claim: dict[str, Any], *, used_ids: set[str], allow_reuse: bool) -> int:
    hints = BEAT_HINTS[beat_type]
    tags = set(claim.get('tags', []))
    segments = set(claim.get('sourceSegmentIndexes', []))
    score = int(claim.get('score', 0))
    if claim['claimId'] in used_ids:
        score -= 30 if allow_reuse else 500
    if hints['preferred_tags'] & tags:
        score += 34
    if hints['preferred_segments'] & segments:
        score += 20
    if beat_type in {'hook', 'escalation'} and 'question' in tags:
        score += 18
    if beat_type == 'contradiction' and 'contrast' in tags:
        score += 18
    if beat_type == 'twist' and ({'admission', 'answer'} & tags):
        score += 22
    if beat_type in {'implication', 'ending'} and 'consequence' in tags:
        score += 20
    if beat_type == 'setup' and segments and min(segments) > 2:
        score -= 25
    if beat_type == 'ending' and 5 not in segments and segments:
        score -= 20
    return score


def _pick_claim(claims: list[dict[str, Any]], beat_type: str, used_ids: set[str], *, allow_reuse: bool = False) -> dict[str, Any]:
    ranked = sorted(
        claims,
        key=lambda claim: (-_score_claim_for_beat(beat_type, claim, used_ids=used_ids, allow_reuse=allow_reuse), _claim_priority_key(claim)),
    )
    return ranked[0]


def _should_add_supporting_claim(beat_type: str) -> bool:
    return beat_type in {'evidence', 'twist', 'payoff'}


def _pick_supporting_claim(
    claims: list[dict[str, Any]],
    beat_type: str,
    primary_claim: dict[str, Any],
    used_ids: set[str],
) -> dict[str, Any] | None:
    primary_tags = set(primary_claim.get('tags', []))
    primary_segments = set(primary_claim.get('sourceSegmentIndexes', []))
    candidates = []
    for claim in claims:
        if claim['claimId'] == primary_claim['claimId']:
            continue
        score = int(claim.get('score', 0))
        if claim['claimId'] in used_ids:
            score -= 25
        tags = set(claim.get('tags', []))
        segments = set(claim.get('sourceSegmentIndexes', []))
        if primary_tags & tags:
            score += 12
        if primary_segments & segments:
            score += 10
        if beat_type == 'evidence' and {'specificity', 'legal', 'research', 'product', 'safety'} & tags:
            score += 16
        if beat_type == 'twist' and {'admission', 'answer', 'contrast'} & tags:
            score += 16
        if beat_type == 'payoff' and {'contrast', 'consequence', 'admission'} & tags:
            score += 16
        candidates.append((score, claim))
    if not candidates:
        return None
    candidates.sort(key=lambda item: (-item[0], _claim_priority_key(item[1])))
    best = candidates[0][1]
    return best if best['claimId'] != primary_claim['claimId'] else None


def _build_core_conflict(claims: list[dict[str, Any]]) -> dict[str, str]:
    if not claims:
        return {'setup': '', 'contradiction': '', 'payoff': ''}
    setup_claim = next(
        (claim for claim in claims if 'question' not in set(claim.get('tags', [])) and claim.get('unitType') == 'sentence'),
        claims[0],
    )
    contradiction_claim = next(
        (claim for claim in claims if 'contrast' in set(claim.get('tags', []))),
        setup_claim,
    )
    payoff_claim = next(
        (claim for claim in claims if {'consequence', 'admission', 'answer'} & set(claim.get('tags', []))),
        contradiction_claim,
    )
    return {
        'setup': setup_claim.get('claimText', ''),
        'contradiction': contradiction_claim.get('claimText', ''),
        'payoff': payoff_claim.get('claimText', ''),
    }


def build_story_arc(video_input: dict[str, Any], claim_units: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, str]]:
    target_scene_count = determine_target_scene_count(video_input, claim_units)
    target_scene_count = max(SCENE_COUNT_RULES['minScenes'], min(SCENE_COUNT_RULES['maxScenes'], target_scene_count))
    beat_types = list(BEAT_TYPE_ORDER_BY_SCENE_COUNT[target_scene_count])
    claims = _claims_in_story_order(claim_units)
    if not claims:
        return [], {'setup': '', 'contradiction': '', 'payoff': ''}

    core_conflict = _build_core_conflict(claims)
    used_ids: set[str] = set()
    beats: list[dict[str, Any]] = []
    story_state = {
        'setup': core_conflict['setup'],
        'latestClaim': '',
        'openLoop': core_conflict['setup'],
        'contradiction': '',
        'payoff': '',
    }
    for index, beat_type in enumerate(beat_types, start=1):
        allow_reuse = beat_type in {'payoff', 'ending'}
        primary_claim = _pick_claim(claims, beat_type, used_ids, allow_reuse=allow_reuse)
        used_ids.add(primary_claim['claimId'])
        claim_ids = [primary_claim['claimId']]

        if _should_add_supporting_claim(beat_type):
            supporting_claim = _pick_supporting_claim(claims, beat_type, primary_claim, used_ids)
            if supporting_claim and supporting_claim['claimId'] not in claim_ids:
                claim_ids.append(supporting_claim['claimId'])
                used_ids.add(supporting_claim['claimId'])

        source_segment_indexes = sorted(
            {
                seg
                for claim_id in claim_ids
                for claim in claims
                if claim['claimId'] == claim_id
                for seg in claim.get('sourceSegmentIndexes', [])
            }
        )
        input_state = dict(story_state)
        story_state['latestClaim'] = primary_claim.get('claimText', '')
        if beat_type == 'contradiction':
            story_state['contradiction'] = primary_claim.get('claimText', '')
            story_state['openLoop'] = primary_claim.get('claimText', '')
        elif beat_type in {'implication', 'payoff'}:
            story_state['payoff'] = primary_claim.get('claimText', '')
            story_state['openLoop'] = primary_claim.get('claimText', '')
        elif beat_type == 'ending':
            story_state['openLoop'] = primary_claim.get('claimText', '')
        output_state = dict(story_state)

        beats.append({
            'beatId': f"beat_{index:03d}",
            'beatIndex': index,
            'beatType': beat_type,
            'goal': GOAL_BY_BEAT[beat_type],
            'claimIds': claim_ids,
            'sourceSegmentIndexes': source_segment_indexes,
            'emotion': EMOTION_BY_BEAT[beat_type],
            'tensionLevel': min(10, 4 + index),
            'inputState': input_state,
            'outputState': output_state,
        })
    return beats, core_conflict


def assign_beat_durations(beats: list[dict[str, Any]], target_total_ms: int) -> list[dict[str, Any]]:
    if not beats:
        return beats

    weight_map = {
        'hook': 0.82,
        'setup': 0.92,
        'escalation': 0.98,
        'evidence': 0.96,
        'contradiction': 1.08,
        'twist': 1.08,
        'implication': 0.94,
        'payoff': 1.02,
        'ending': 0.86,
    }
    weights = [weight_map.get(beat['beatType'], 1.0) for beat in beats]
    weight_sum = sum(weights) or 1.0
    min_scene_ms = DURATION_RULES['typicalSceneMinMs']
    max_scene_ms = DURATION_RULES['typicalSceneMaxMs']
    hard_max_ms = DURATION_RULES['hardSceneMaxMs']
    total_min = min_scene_ms * len(beats)
    effective_total = max(total_min, int(target_total_ms * 0.52))

    assigned: list[dict[str, Any]] = []
    for beat, weight in zip(beats, weights):
        raw_ms = int(round(effective_total * (weight / weight_sum)))
        beat_type = beat['beatType']
        if beat_type == 'hook':
            target_ms = min(DURATION_RULES['hookMaxMs'], max(3200, raw_ms))
        else:
            target_ms = min(max_scene_ms, max(min_scene_ms, raw_ms))
        if beat_type in {'contradiction', 'twist', 'payoff'}:
            target_ms = min(hard_max_ms, max(target_ms, 4200))
        assigned.append({**beat, 'targetDurationMs': target_ms})
    return assigned


def build_story_beats(video_input: dict[str, Any], claim_units: dict[str, Any]) -> dict[str, Any]:
    beats, core_conflict = build_story_arc(video_input, claim_units)
    estimated_total_ms = int(
        round(sum(float(segment.get('estimatedDurationSec', 0.0)) for segment in video_input.get('narration', {}).get('segments', [])) * 1000)
    )
    beats = assign_beat_durations(beats, estimated_total_ms)
    return {
        'version': 1,
        'targetSceneCount': len(beats),
        'estimatedTotalDurationMs': estimated_total_ms,
        'coreConflict': core_conflict,
        'beats': beats,
    }
