from __future__ import annotations

import re
from typing import Any

from .constants import (
    ALLOWED_VISUAL_PLAN_TYPES,
    BEAT_TO_AUDIO_POLICY,
    BEAT_TO_RETENTION,
    BEAT_TO_SCENE_TYPE,
    BEAT_TO_TTS,
    BEAT_TO_VISUAL,
    DEFAULT_CAPTION_PLAN,
    DEFAULT_PAUSE_AFTER_MS,
    DURATION_RULES,
    VI_STOPWORDS,
)

WORD_RE = re.compile(r"[\wÀ-ỹ']+", re.UNICODE)
MULTISPACE_RE = re.compile(r'\s+')
TRAILING_PUNCT_RE = re.compile(r'[.!?]+$')

GENERIC_PREFIXES = (
    'câu hỏi đặt ra là',
    'điều đáng chú ý là',
    'điểm đáng chú ý là',
    'một chi tiết đáng chú ý',
    'điều này cho thấy',
    'nói cách khác',
)

GENERIC_HEADLINE_TEMPLATES = {
    'hook': ('Câu hỏi lớn', 'Điểm nóng nhất', 'Vấn đề vừa bật ra'),
    'setup': ('Bối cảnh chính', 'Chuyện đang xoay quanh', 'Điểm bị soi kỹ'),
    'escalation': ('Áp lực tăng', 'Câu hỏi dồn lên', 'Tension bắt đầu tăng'),
    'evidence': ('Chi tiết cụ thể', 'Bằng chứng nằm đây', 'Chi tiết khóa lại'),
    'contradiction': ('Mâu thuẫn lộ ra', 'Lý lẽ đang lệch', 'Điểm tự va nhau'),
    'twist': ('Cú xoay xuất hiện', 'Câu trả lời đổi chiều', 'Twist nằm ở đây'),
    'implication': ('Vì sao chuyện này lớn', 'Hệ quả bắt đầu lộ', 'Ý nghĩa thật sự'),
    'payoff': ('Điểm chốt nằm đây', 'Đòn cuối ở đây', 'Toàn bộ chuyện dồn lại'),
    'ending': ('Điều còn đọng lại', 'Câu chuyện chưa dừng', 'Ảnh hưởng còn kéo dài'),
}

GENERIC_SPOKEN_TEMPLATES = {
    'hook': 'Điều đáng chú ý là {focus}',
    'setup': 'Cụ thể, {focus}',
    'escalation': 'Rồi áp lực tăng lên khi {focus}',
    'evidence': 'Đáng chú ý là {focus}',
    'contradiction': 'Nhưng mâu thuẫn nằm ở chỗ {focus}',
    'twist': 'Quan trọng hơn, {focus}',
    'implication': 'Vì vậy, {focus}',
    'payoff': 'Điểm chốt là {focus}',
    'ending': 'Cuối cùng, {focus}',
}

TRANSITIONS_BY_BEAT = {
    'hook': '',
    'setup': 'Cụ thể hơn',
    'escalation': 'Nhưng áp lực bắt đầu tăng khi',
    'evidence': 'Đáng chú ý hơn là',
    'contradiction': 'Nhưng vấn đề nằm ở chỗ',
    'twist': 'Quan trọng hơn',
    'implication': 'Vì thế',
    'payoff': 'Từ đó mới thấy',
    'ending': 'Cuối cùng',
}


def _normalize_text(text: str) -> str:
    return MULTISPACE_RE.sub(' ', (text or '').replace('\n', ' ').strip())


def _normalize_lower(text: str) -> str:
    return _normalize_text(text).lower()


def _strip_generic_prefixes(text: str) -> str:
    cleaned = _normalize_text(text)
    lowered = cleaned.lower()
    changed = True
    while changed and lowered:
        changed = False
        for prefix in GENERIC_PREFIXES:
            if lowered.startswith(prefix + ' '):
                cleaned = cleaned[len(prefix):].strip(' ,:;.-')
                lowered = cleaned.lower()
                changed = True
                break
    return cleaned


def _trim_words(text: str, max_words: int) -> str:
    words = _normalize_text(text).split()
    if len(words) <= max_words:
        return ' '.join(words).rstrip(' ,;:')
    return ' '.join(words[:max_words]).rstrip(' ,;:')


def _ensure_sentence(text: str, ending: str = '.') -> str:
    normalized = TRAILING_PUNCT_RE.sub('', _normalize_text(text)).strip()
    return normalized + ending if normalized else ''


def _claim_lookup(claim_units: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {claim['claimId']: claim for claim in claim_units.get('claims', [])}


def _headline_keywords(text: str, max_words: int = 4) -> list[str]:
    ordered = []
    seen: set[str] = set()
    for token in WORD_RE.findall(text):
        lowered = token.lower()
        if lowered in VI_STOPWORDS:
            continue
        if lowered in seen:
            continue
        seen.add(lowered)
        ordered.append(token)
    return ordered[:max_words]


def _build_claim_bundle(claim_lookup: dict[str, dict[str, Any]], claim_ids: list[str]) -> list[dict[str, Any]]:
    return [claim_lookup[claim_id] for claim_id in claim_ids if claim_id in claim_lookup]


def _claim_focus_text(claim: dict[str, Any] | None, max_words: int = 20) -> str:
    if not claim:
        return ''
    source_text = _normalize_text(claim.get('sourceText') or claim.get('claimText', ''))
    text = _strip_generic_prefixes(source_text)
    text = text.lstrip(',:;.- ')
    text = _trim_words(text, max_words)
    if not text:
        return ''
    return text[0].upper() + text[1:]


def _claim_focus_question(claim: dict[str, Any] | None, max_words: int = 18) -> str:
    focus = _claim_focus_text(claim, max_words)
    if not focus:
        return ''
    focus = TRAILING_PUNCT_RE.sub('', focus)
    return focus + '?'


def _claim_sentence_text(claim: dict[str, Any] | None, max_words: int = 24) -> str:
    if not claim:
        return ''
    source_text = _normalize_text(claim.get('sourceText') or claim.get('claimText', ''))
    if not source_text:
        source_text = _normalize_text(claim.get('claimText', ''))
    trimmed = _trim_words(_strip_generic_prefixes(source_text), max_words)
    return trimmed[0].upper() + trimmed[1:] if trimmed else ''


def _base_headline_candidates(beat_type: str, claim_text: str, tags: set[str]) -> list[str]:
    keywords = _headline_keywords(claim_text, max_words=4)
    candidates = list(GENERIC_HEADLINE_TEMPLATES[beat_type])
    if keywords:
        headline = ' '.join(keywords)
        if 'question' in tags:
            headline = headline.rstrip(' ?') + '?'
        candidates.insert(0, headline)
    if 'question' in tags:
        candidates.append('Câu hỏi chưa gỡ')
    if 'contrast' in tags:
        candidates.append('Mâu thuẫn hiện rõ')
    if 'consequence' in tags:
        candidates.append('Hệ quả bắt đầu lộ')
    return candidates


def _choose_headline(candidates: list[str]) -> str:
    scored = []
    for headline in candidates:
        normalized = _normalize_text(headline)
        if not normalized:
            continue
        words = normalized.split()
        score = 0
        if len(words) <= 4:
            score += 20
        elif len(words) <= 6:
            score += 10
        score -= max(0, len(words) - 6) * 5
        score -= max(0, len(normalized) - 28)
        if normalized.endswith('?'):
            score += 4
        scored.append((score, normalized))
    scored.sort(key=lambda item: (-item[0], len(item[1])))
    return scored[0][1] if scored else 'Điểm chính'


def _fit_two_lines(headline: str) -> str:
    words = headline.split()
    if len(words) <= 3:
        return headline
    best = headline
    best_score = None
    for cut in range(1, len(words)):
        left = ' '.join(words[:cut])
        right = ' '.join(words[cut:])
        if len(left.split()) > 3 or len(right.split()) > 3:
            continue
        score = abs(len(left) - len(right))
        if best_score is None or score < best_score:
            best_score = score
            best = left + '\n' + right
    return best


def _headline_options_for_beat(beat: dict[str, Any], claims: list[dict[str, Any]]) -> list[str]:
    primary = claims[0] if claims else {'claimText': beat.get('goal', ''), 'tags': ['general']}
    tags = set(primary.get('tags', []))
    candidates = _base_headline_candidates(beat['beatType'], primary.get('claimText', ''), tags)
    unique = []
    seen = set()
    for candidate in candidates:
        normalized = _normalize_text(candidate)
        if not normalized or normalized.lower() in seen:
            continue
        seen.add(normalized.lower())
        unique.append(_fit_two_lines(normalized))
        if len(unique) >= 3:
            break
    return unique or [_fit_two_lines(_choose_headline(list(GENERIC_HEADLINE_TEMPLATES[beat['beatType']]))) ]


def _compose_content_summary(beat: dict[str, Any], claims: list[dict[str, Any]], article: dict[str, Any]) -> str:
    if not claims:
        return _normalize_text(beat.get('goal', '') or article.get('title', ''))
    primary_sentence = _claim_sentence_text(claims[0], 22)
    secondary_sentence = _claim_sentence_text(claims[1], 18) if len(claims) > 1 else ''
    if beat['beatType'] == 'contradiction' and secondary_sentence:
        return _ensure_sentence(f'{primary_sentence}, nhưng {secondary_sentence.lower()}')
    if beat['beatType'] in {'evidence', 'payoff', 'implication'} and secondary_sentence:
        return _ensure_sentence(f'{primary_sentence}. {secondary_sentence}')
    return _ensure_sentence(primary_sentence)


def generate_spoken_text_for_beat(beat: dict[str, Any], claims: list[dict[str, Any]], article: dict[str, Any]) -> str:
    beat_type = beat['beatType']
    primary = claims[0] if claims else {'claimText': article.get('title', ''), 'tags': ['general']}
    secondary = claims[1] if len(claims) > 1 else None
    tags = set(primary.get('tags', []))
    focus = _claim_focus_text(primary, 22)
    support = _claim_sentence_text(secondary, 16) if secondary else ''
    primary_sentence = _claim_sentence_text(primary, 24)
    transition = TRANSITIONS_BY_BEAT.get(beat_type, '')
    input_state = beat.get('inputState', {})
    previous_open_loop = _normalize_text(str(input_state.get('openLoop', '')))

    if not focus:
        focus = _trim_words(article.get('title', '') or beat.get('goal', ''), 20)
    if not primary_sentence:
        primary_sentence = focus

    if 'question' in tags and beat_type == 'hook':
        return _ensure_sentence(_claim_focus_question(primary, 18), '?')

    if beat_type == 'setup':
        return _ensure_sentence(primary_sentence)

    if beat_type == 'escalation':
        if previous_open_loop:
            return _ensure_sentence(f'{transition} {focus.lower()}, câu hỏi ban đầu càng khó né tránh hơn')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    if beat_type == 'evidence':
        if support:
            return _ensure_sentence(f'{transition} {focus.lower()}, còn chi tiết khóa lại là {support.lower()}')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    if beat_type == 'contradiction':
        if support:
            return _ensure_sentence(f'{transition} {focus.lower()}, trong khi {support.lower()}')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    if beat_type == 'twist':
        if support:
            return _ensure_sentence(f'{transition} {focus.lower()}, khiến toàn bộ câu chuyện đổi hướng sang {support.lower()}')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    if beat_type == 'implication':
        if support:
            return _ensure_sentence(f'{transition} {focus.lower()}, và hệ quả dễ thấy nhất là {support.lower()}')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    if beat_type == 'payoff':
        if support:
            return _ensure_sentence(f'{transition} {focus.lower()}, nên điều còn lại không chỉ là {support.lower()}')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    if beat_type == 'ending':
        if support:
            return _ensure_sentence(f'{transition} {focus.lower()}, và đó là lý do câu chuyện này còn tiếp tục ám vào cách chúng ta nhìn thị trường')
        return _ensure_sentence(f'{transition} {focus.lower()}')

    template = GENERIC_SPOKEN_TEMPLATES[beat_type]
    ending = '?' if beat_type == 'hook' and 'question' in tags else '.'
    return _ensure_sentence(template.format(focus=focus), ending)


def generate_screen_text_for_beat(beat: dict[str, Any], claims: list[dict[str, Any]]) -> tuple[str, list[str]]:
    options = _headline_options_for_beat(beat, claims)
    return options[0], options


def _purpose_for_beat(beat_type: str) -> str:
    return {
        'hook': 'Open with the sharpest curiosity gap for the AI news short.',
        'setup': 'Set the context in one fast beat.',
        'escalation': 'Raise the tension with a sharper follow-up point.',
        'evidence': 'Deliver a specific factual detail.',
        'contradiction': 'Expose the contradiction directly.',
        'twist': 'Deliver the reversal or surprising turn.',
        'implication': 'Explain why the contradiction matters.',
        'payoff': 'Land the strongest takeaway.',
        'ending': 'Close with the broader implication.',
    }[beat_type]


def scene_type_from_beat(beat_type: str) -> str:
    return BEAT_TO_SCENE_TYPE[beat_type]


def default_tts_for_editorial(beat_type: str) -> dict[str, Any]:
    config = BEAT_TO_TTS[beat_type].copy()
    config.setdefault('pauseAfterMs', DEFAULT_PAUSE_AFTER_MS.get(scene_type_from_beat(beat_type), 180))
    return config


def default_visual_for_editorial(beat_type: str) -> dict[str, Any]:
    config = BEAT_TO_VISUAL[beat_type].copy()
    if config['type'] not in ALLOWED_VISUAL_PLAN_TYPES:
        raise ValueError(f"Invalid visual type for beat={beat_type}: {config['type']}")
    return config


def default_audio_policy_for_editorial(beat_type: str) -> dict[str, Any]:
    return BEAT_TO_AUDIO_POLICY[beat_type].copy()


def _fact_source_for_scene(claims: list[dict[str, Any]], article: dict[str, Any]) -> dict[str, Any]:
    return {
        'claimIds': [claim['claimId'] for claim in claims],
        'sourceSegmentIndexes': sorted({seg for claim in claims for seg in claim.get('sourceSegmentIndexes', [])}),
        'articleUrl': article.get('url'),
        'articleSource': article.get('source'),
    }


def _headline_strength(screen_text: str) -> str:
    flattened = screen_text.replace('\n', ' ').strip()
    word_count = len(flattened.split())
    if word_count <= 3:
        return 'high'
    if word_count <= 6:
        return 'medium'
    return 'low'


def _duration_block(beat: dict[str, Any], beat_type: str) -> dict[str, Any]:
    target_ms = int(beat['targetDurationMs'])
    if beat_type == 'hook':
        target_ms = min(target_ms, DURATION_RULES['hookMaxMs'])
    else:
        target_ms = min(target_ms, DURATION_RULES['hardSceneMaxMs'])
    return {
        'estimatedDurationMs': target_ms,
        'actualVoiceDurationMs': None,
        'pauseAfterMs': default_tts_for_editorial(beat_type)['pauseAfterMs'],
    }


def build_scene_plan_v2(video_input: dict[str, Any], claim_units: dict[str, Any], story_beats: dict[str, Any]) -> dict[str, Any]:
    article = video_input.get('article', {})
    claim_lookup = _claim_lookup(claim_units)
    scenes = []

    story_arc = {
        'headline': _normalize_text(article.get('title', '')),
        'sceneCount': len(story_beats.get('beats', [])),
        'arcBeats': [beat.get('beatType') for beat in story_beats.get('beats', [])],
    }
    core_conflict = story_beats.get('coreConflict') or {
        'setup': '',
        'contradiction': '',
        'payoff': '',
    }

    for beat in story_beats.get('beats', []):
        beat_type = beat['beatType']
        scene_type = scene_type_from_beat(beat_type)
        claims = _build_claim_bundle(claim_lookup, beat.get('claimIds', []))
        spoken_text = generate_spoken_text_for_beat(beat, claims, article)
        screen_text, alt_headlines = generate_screen_text_for_beat(beat, claims)
        visual_plan = default_visual_for_editorial(beat_type)
        audio_policy = default_audio_policy_for_editorial(beat_type)
        tts = default_tts_for_editorial(beat_type)
        retention = BEAT_TO_RETENTION[beat_type].copy()
        fact_source = _fact_source_for_scene(claims, article)
        content_summary = _compose_content_summary(beat, claims, article)

        scenes.append({
            'sceneId': f"scene_{beat['beatIndex']:03d}",
            'sceneIndex': beat['beatIndex'],
            'beatType': beat_type,
            'sceneType': scene_type,
            'purpose': _purpose_for_beat(beat_type),
            'contentSummary': content_summary,
            'spokenText': spoken_text,
            'screenText': screen_text,
            'altHeadlineOptions': alt_headlines,
            'emotionTarget': retention['emotionTarget'],
            'retentionGoal': retention['retentionGoal'],
            'duration': _duration_block(beat, beat_type),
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
            'visualPlan': visual_plan,
            'audioPolicy': audio_policy,
            'retentionRole': retention['retentionRole'],
            'visualBeatEveryMs': retention['visualBeatEveryMs'],
            'patternInterrupt': retention['patternInterrupt'],
            'energyCurve': retention['energyCurve'],
            'headlineStrength': _headline_strength(screen_text),
            'CTAOpportunity': retention['CTAOpportunity'],
            'factSource': fact_source,
        })

    return {
        'version': 2,
        'videoInputRef': 'video_input.json',
        'storyArc': story_arc,
        'coreConflict': core_conflict,
        'scenes': scenes,
    }


def compile_scene_plan_v2_to_legacy(scene_plan_v2: dict[str, Any]) -> dict[str, Any]:
    scenes = []
    for scene in scene_plan_v2.get('scenes', []):
        scenes.append({
            'sceneId': scene['sceneId'],
            'sceneIndex': scene['sceneIndex'],
            'sceneType': scene['sceneType'],
            'purpose': scene['purpose'],
            'contentSummary': scene['contentSummary'],
            'spokenText': scene['spokenText'],
            'screenText': scene['screenText'],
            'duration': scene['duration'],
            'tts': scene['tts'],
            'captionPlan': scene['captionPlan'],
            'visualPlan': scene['visualPlan'],
            'audioPolicy': scene['audioPolicy'],
            'retentionRole': scene['retentionRole'],
            'retentionGoal': scene['retentionGoal'],
            'emotionTarget': scene['emotionTarget'],
            'visualBeatEveryMs': scene['visualBeatEveryMs'],
            'patternInterrupt': scene['patternInterrupt'],
            'energyCurve': scene['energyCurve'],
            'headlineStrength': scene['headlineStrength'],
            'CTAOpportunity': scene['CTAOpportunity'],
            'factSource': scene['factSource'],
            'altHeadlineOptions': scene.get('altHeadlineOptions', []),
            'beatType': scene.get('beatType'),
        })
    return {
        'version': 1,
        'videoInputRef': scene_plan_v2.get('videoInputRef', 'video_input.json'),
        'storyArc': scene_plan_v2.get('storyArc', {}),
        'coreConflict': scene_plan_v2.get('coreConflict', ''),
        'scenes': scenes,
    }
