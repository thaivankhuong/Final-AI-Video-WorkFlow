from __future__ import annotations

import re
from typing import Any

TITLE_BONUS = 24
SUMMARY_BONUS = 8
SEGMENT_BONUS = 16
CLAUSE_BONUS = 10
SENTENCE_BONUS = 14
COMPLETE_SENTENCE_BONUS = 10
CLAUSE_PENALTY = 8

SPLIT_RE = re.compile(r'(?<=[.!?])\s+')
CLAUSE_SPLIT_RE = re.compile(r'\s*[,;:]\s*')
MULTISPACE_RE = re.compile(r'\s+')
PUNCT_TRIM_RE = re.compile(r'^[\s,;:.-]+|[\s,;:.-]+$')
WORD_RE = re.compile(r"[\wÀ-ỹ']+", re.UNICODE)
DIGIT_RE = re.compile(r'\d+')

DISCOURSE_PREFIXES = (
    'câu hỏi đặt ra là',
    'điều đáng chú ý là',
    'điểm đáng nói là',
    'nói cách khác',
    'một chi tiết đáng chú ý',
    'một điểm đáng chú ý',
    'ở đây',
    'vì vậy',
    'sau đó',
    'tiếp theo',
)

WEAK_PHRASES = (
    'đây mới là điểm nhấn thực sự',
    'nhưng không dừng lại ở đó',
    'một chi tiết đáng chú ý đang dần lộ diện',
    'this video makes a compelling argument',
    'there are compelling reasons to believe',
    'a free daily digest of the news that matters most',
)

TAG_SIGNALS = {
    'legal': {'đạo luật', 'pháp lý', 'phiên tòa', 'kiện', 'luật sư', 'quy định', 'quản lý'},
    'safety': {'an toàn', 'rủi ro', 'giá trị', 'dữ liệu huấn luyện', 'thiên lệch', 'phân biệt', 'mô hình'},
    'business': {'lợi nhuận', 'doanh thu', 'kinh doanh', 'định giá', 'chi phí', 'thị phần', 'uy tín'},
    'research': {'nghiên cứu', 'mô hình', 'benchmark', 'paper', 'thử nghiệm', 'đánh giá'},
    'product': {'ra mắt', 'tính năng', 'ứng dụng', 'sản phẩm', 'cập nhật', 'tích hợp'},
    'consequence': {'tác động', 'hệ quả', 'ảnh hưởng', 'định hình', 'thay đổi', 'đe dọa'},
}

QUESTION_MARKERS = ('liệu', 'nếu', 'có phải', 'đến mức nào', 'hay không')
CONTRAST_MARKERS = ('nhưng', 'tuy nhiên', 'trái lại', 'dù vậy', 'đi ngược', 'mâu thuẫn')
ADMISSION_MARKERS = ('thừa nhận', 'xác nhận', 'đồng ý', 'cho rằng đó là vấn đề chung', 'không phủ nhận')
CAUSE_MARKERS = ('vì', 'bởi vì', 'do', 'khi', 'nên', 'khiến', 'dẫn đến')


RELATION_TYPE_MARKERS = {
    'question': QUESTION_MARKERS,
    'contrast': CONTRAST_MARKERS,
    'admission': ADMISSION_MARKERS,
    'cause': CAUSE_MARKERS,
}


def normalize_text(text: str) -> str:
    text = (text or '').replace('\n', ' ').replace('“', '"').replace('”', '"').strip()
    text = MULTISPACE_RE.sub(' ', text)
    return PUNCT_TRIM_RE.sub('', text)


def split_sentences(text: str) -> list[str]:
    normalized = normalize_text(text)
    if not normalized:
        return []
    return [normalize_text(part) for part in SPLIT_RE.split(normalized) if normalize_text(part)]


def split_clauses(text: str) -> list[str]:
    clauses = []
    for sentence in split_sentences(text):
        for part in CLAUSE_SPLIT_RE.split(sentence):
            cleaned = normalize_text(part)
            if cleaned:
                clauses.append(cleaned)
    return clauses


def _strip_discourse_prefix(text: str) -> str:
    cleaned = normalize_text(text)
    lowered = cleaned.lower()
    changed = True
    while changed and lowered:
        changed = False
        for prefix in DISCOURSE_PREFIXES:
            if lowered.startswith(prefix + ' '):
                cleaned = cleaned[len(prefix):].strip(' ,:;.-')
                lowered = cleaned.lower()
                changed = True
                break
    return cleaned


def clean_claim_text(text: str) -> str:
    cleaned = _strip_discourse_prefix(text)
    cleaned = MULTISPACE_RE.sub(' ', cleaned).strip(' ,;:')
    return cleaned


def infer_tags(text: str) -> list[str]:
    lowered = text.lower()
    tags: set[str] = set()
    for tag, keywords in TAG_SIGNALS.items():
        if any(keyword in lowered for keyword in keywords):
            tags.add(tag)
    if '?' in text or any(marker in lowered for marker in QUESTION_MARKERS):
        tags.add('question')
    if any(marker in lowered for marker in CONTRAST_MARKERS):
        tags.add('contrast')
    if any(marker in lowered for marker in ADMISSION_MARKERS):
        tags.add('admission')
        tags.add('answer')
    if DIGIT_RE.search(text):
        tags.add('specificity')
    return sorted(tags) or ['general']


def is_informative_candidate(text: str) -> bool:
    lowered = normalize_text(text).lower()
    if not lowered or lowered in WEAK_PHRASES:
        return False
    word_count = len(WORD_RE.findall(lowered))
    if word_count < 5:
        return False
    if lowered.startswith('và ') or lowered.startswith('nhưng '):
        lowered = lowered.split(' ', 1)[1]
        word_count = len(WORD_RE.findall(lowered))
    return word_count >= 5


def is_standalone_claim(text: str) -> bool:
    lowered = normalize_text(text).lower()
    if not lowered:
        return False
    if lowered.startswith(('khi ', 'nếu ', 'để ', 'mà ', 'vì ')):
        return False
    return lowered.endswith(('.', '!', '?')) or len(WORD_RE.findall(lowered)) >= 10


def infer_relation_type(text: str) -> str:
    lowered = normalize_text(text).lower()
    for relation_type, markers in RELATION_TYPE_MARKERS.items():
        if any(marker in lowered for marker in markers):
            return relation_type
    return 'statement'


def infer_narrative_role_hints(text: str, tags: list[str]) -> list[str]:
    hints: list[str] = []
    tag_set = set(tags)
    relation_type = infer_relation_type(text)
    if 'question' in tag_set:
        hints.append('hook')
    if relation_type in {'statement', 'cause'}:
        hints.append('setup')
    if 'specificity' in tag_set or {'legal', 'research', 'product', 'safety'} & tag_set:
        hints.append('evidence')
    if 'contrast' in tag_set:
        hints.append('contradiction')
    if 'admission' in tag_set or 'answer' in tag_set:
        hints.append('twist')
    if 'consequence' in tag_set or relation_type == 'cause':
        hints.append('implication')
    if not hints:
        hints.append('general')
    return hints


def score_claim_candidate(sentence: str, *, source_kind: str, segment_index: int | None = None, unit_type: str = 'sentence') -> int:
    lowered = sentence.lower()
    score = len(WORD_RE.findall(sentence)) * 2
    if source_kind == 'title':
        score += TITLE_BONUS
    elif source_kind == 'summary':
        score += max(0, SUMMARY_BONUS - 6)
    elif source_kind == 'segment_clause':
        score += CLAUSE_BONUS
    else:
        score += SEGMENT_BONUS
    if unit_type == 'sentence':
        score += SENTENCE_BONUS
        if is_standalone_claim(sentence):
            score += COMPLETE_SENTENCE_BONUS
    else:
        score -= CLAUSE_PENALTY
    if segment_index is not None:
        score += max(0, 8 - min(segment_index, 8))
    if '?' in sentence:
        score += 18
    if ':' in sentence:
        score += 4
    if any(marker in lowered for marker in QUESTION_MARKERS):
        score += 10
    if any(marker in lowered for marker in CONTRAST_MARKERS):
        score += 12
    if any(marker in lowered for marker in ADMISSION_MARKERS):
        score += 12
    if DIGIT_RE.search(sentence):
        score += 8
    if any(keyword in lowered for keywords in TAG_SIGNALS.values() for keyword in keywords):
        score += 8
    return score


def _candidate_record(text: str, source_kind: str, source_segment_indexes: list[int], *, unit_type: str, source_text: str) -> dict[str, Any]:
    return {
        'text': clean_claim_text(text),
        'sourceKind': source_kind,
        'sourceSegmentIndexes': source_segment_indexes,
        'unitType': unit_type,
        'sourceText': normalize_text(source_text),
    }


def _build_candidate_records(video_input: dict[str, Any]) -> list[dict[str, Any]]:
    article = video_input.get('article', {})
    narration = video_input.get('narration', {})
    candidates: list[dict[str, Any]] = []

    for segment in narration.get('segments', []):
        segment_index = segment['index']
        segment_text = segment.get('text', '')
        for sentence in split_sentences(segment_text):
            candidates.append(_candidate_record(sentence, 'segment', [segment_index], unit_type='sentence', source_text=sentence))
        for clause in split_clauses(segment_text):
            candidates.append(_candidate_record(clause, 'segment_clause', [segment_index], unit_type='clause', source_text=segment_text))

    for sentence in split_sentences(article.get('summary', '')):
        candidates.append(_candidate_record(sentence, 'summary', [], unit_type='sentence', source_text=sentence))

    title = normalize_text(article.get('title', ''))
    if title:
        candidates.append(_candidate_record(title, 'title', [], unit_type='sentence', source_text=title))
    return candidates


def _dedupe_candidates(candidates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    deduped: dict[str, dict[str, Any]] = {}
    priority = {'segment': 4, 'segment_clause': 3, 'summary': 2, 'title': 1}
    for item in candidates:
        key = normalize_text(item['text']).lower()
        if not key:
            continue
        existing = deduped.get(key)
        if not existing:
            deduped[key] = item.copy()
            continue
        merged = existing.copy()
        merged['sourceSegmentIndexes'] = sorted(set(existing.get('sourceSegmentIndexes', [])) | set(item.get('sourceSegmentIndexes', [])))
        if priority[item['sourceKind']] > priority[existing['sourceKind']]:
            merged['sourceKind'] = item['sourceKind']
            merged['sourceText'] = item.get('sourceText', merged.get('sourceText', ''))
        if item.get('unitType') == 'sentence' or existing.get('unitType') != 'sentence':
            merged['unitType'] = item.get('unitType', existing.get('unitType', 'sentence'))
        deduped[key] = merged
    return list(deduped.values())


def _fallback_claims(video_input: dict[str, Any]) -> list[dict[str, Any]]:
    segments = video_input.get('narration', {}).get('segments', [])
    fallback = []
    for segment in segments[:8]:
        sentence_candidates = split_sentences(segment.get('text', '')) or split_clauses(segment.get('text', ''))[:2]
        for candidate in sentence_candidates[:2]:
            cleaned = clean_claim_text(candidate)
            if not cleaned:
                continue
            tags = infer_tags(cleaned)
            fallback.append({
                'claimId': f"claim_{len(fallback)+1:03d}",
                'claimText': cleaned,
                'sourceKind': 'segment' if candidate in split_sentences(segment.get('text', '')) else 'segment_clause',
                'sourceSegmentIndexes': [segment['index']],
                'confidence': 0.5,
                'score': 1,
                'tags': tags,
                'unitType': 'sentence' if candidate in split_sentences(segment.get('text', '')) else 'clause',
                'standalone': is_standalone_claim(cleaned),
                'narrativeRoleHints': infer_narrative_role_hints(cleaned, tags),
                'relationType': infer_relation_type(cleaned),
                'sourceText': normalize_text(segment.get('text', '')),
            })
            if len(fallback) >= 8:
                return fallback
    return fallback


def _rank_candidates(candidates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    ranked: list[dict[str, Any]] = []
    for item in candidates:
        text = clean_claim_text(item['text'])
        if not is_informative_candidate(text):
            continue
        tags = infer_tags(text)
        ranked.append({
            'text': text,
            'sourceKind': item['sourceKind'],
            'sourceSegmentIndexes': item['sourceSegmentIndexes'],
            'unitType': item.get('unitType', 'sentence'),
            'sourceText': item.get('sourceText', text),
            'standalone': is_standalone_claim(text),
            'score': score_claim_candidate(
                text,
                source_kind=item['sourceKind'],
                segment_index=item['sourceSegmentIndexes'][0] if item['sourceSegmentIndexes'] else None,
                unit_type=item.get('unitType', 'sentence'),
            ),
            'tags': tags,
            'relationType': infer_relation_type(text),
            'narrativeRoleHints': infer_narrative_role_hints(text, tags),
        })
    ranked.sort(
        key=lambda item: (
            0 if item['sourceSegmentIndexes'] else 1,
            item['sourceSegmentIndexes'][0] if item['sourceSegmentIndexes'] else 99,
            0 if item['unitType'] == 'sentence' else 1,
            0 if item['standalone'] else 1,
            -item['score'],
            len(item['text']),
        )
    )
    return ranked


def _pick_diverse_candidates(ranked: list[dict[str, Any]]) -> list[dict[str, Any]]:
    selected: list[dict[str, Any]] = []
    seen_texts: set[str] = set()
    per_segment_count: dict[int, int] = {}

    def add_item(item: dict[str, Any]) -> bool:
        key = item['text'].lower()
        if key in seen_texts:
            return False
        seg = item['sourceSegmentIndexes'][0] if item['sourceSegmentIndexes'] else None
        tags = set(item.get('tags', []))
        max_per_segment = 3 if {'admission', 'answer', 'contrast'} & tags else 2
        if seg is not None and per_segment_count.get(seg, 0) >= max_per_segment:
            return False
        selected.append(item)
        seen_texts.add(key)
        if seg is not None:
            per_segment_count[seg] = per_segment_count.get(seg, 0) + 1
        return True

    segment_items = [item for item in ranked if item['sourceSegmentIndexes']]
    non_segment_items = [item for item in ranked if not item['sourceSegmentIndexes']]

    best_by_segment: dict[int, dict[str, Any]] = {}
    for item in segment_items:
        seg = item['sourceSegmentIndexes'][0]
        best_by_segment.setdefault(seg, item)
    for seg in sorted(best_by_segment):
        add_item(best_by_segment[seg])

    for item in segment_items:
        tags = set(item.get('tags', []))
        if {'question', 'contrast', 'admission', 'consequence'} & tags:
            add_item(item)
        if len(selected) >= 10:
            break

    for item in segment_items + non_segment_items:
        add_item(item)
        if len(selected) >= 12:
            break
    return selected


def extract_claim_units(video_input: dict[str, Any]) -> dict[str, Any]:
    ranked = _rank_candidates(_dedupe_candidates(_build_candidate_records(video_input)))
    selected = _pick_diverse_candidates(ranked)

    if len(selected) < 8:
        claims = _fallback_claims(video_input)
    else:
        claims = [
            {
                'claimId': f"claim_{index:03d}",
                'claimText': item['text'],
                'sourceKind': item['sourceKind'],
                'sourceSegmentIndexes': item['sourceSegmentIndexes'],
                'confidence': round(min(0.98, 0.45 + (item['score'] / 100.0)), 2),
                'score': item['score'],
                'tags': item['tags'],
                'unitType': item.get('unitType', 'sentence'),
                'standalone': item.get('standalone', False),
                'narrativeRoleHints': item.get('narrativeRoleHints', ['general']),
                'relationType': item.get('relationType', 'statement'),
                'sourceText': item.get('sourceText', item['text']),
            }
            for index, item in enumerate(selected, start=1)
        ]

    return {
        'version': 1,
        'articleTitle': video_input.get('article', {}).get('title'),
        'sourceArticleUrl': video_input.get('article', {}).get('url'),
        'claims': claims,
    }
