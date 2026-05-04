#!/usr/bin/env python3
import argparse
import functools
import re
from pathlib import Path
from typing import Any

from pipeline_common import get_pipeline_dir, load_json, save_json


MIN_PHRASE_WORDS = 4
MAX_PHRASE_WORDS = 10
MAX_LINE_WORDS = 6
MAX_LINE_CHARS = 38
PHRASE_MODE = 'phrase_v1'

TERMINAL_PUNCTUATION = ('.', '!', '?', ';', ':')
SOFT_PUNCTUATION = (',',)
BAD_ENDING_WORDS = {
    'và', 'nhưng', 'hay', 'hoặc', 'của', 'với', 'trong', 'theo', 'để', 'vì', 'khi', 'là', 'như', 'từ', 'cho',
}
PREFERRED_NEXT_WORDS = {
    'và', 'nhưng', 'còn', 'trong', 'theo', 'để', 'vì', 'khi', 'tuy', 'nếu', 'sau', 'trước', 'rồi', 'nhằm',
}
WHITESPACE_RE = re.compile(r'\s+')


def normalize_text(text: str) -> str:
    return WHITESPACE_RE.sub(' ', text.replace('\n', ' ')).strip()


def tokenize_text(text: str) -> list[str]:
    return [token for token in normalize_text(text).split(' ') if token]


def clean_word(token: str) -> str:
    return token.strip('"“”‘’()[]{}.,!?;:')


def join_tokens(tokens: list[str]) -> str:
    return ' '.join(tokens).strip()


def score_phrase(tokens: list[str], next_token: str | None, is_last: bool) -> int:
    if not tokens:
        return -10_000
    word_count = len(tokens)
    score = 60 - abs(word_count - 6) * 8
    if word_count == 4:
        score -= 12
    if word_count >= 9:
        score -= (word_count - 8) * 10

    last_token = tokens[-1]
    last_clean = clean_word(last_token).lower()
    next_clean = clean_word(next_token).lower() if next_token else None

    if last_token.endswith(TERMINAL_PUNCTUATION):
        score += 55
    elif last_token.endswith(SOFT_PUNCTUATION):
        score += 30

    if next_clean and next_clean in PREFERRED_NEXT_WORDS:
        score += 18

    if last_clean in BAD_ENDING_WORDS:
        score -= 18

    if is_last:
        score += 10

    return score


def split_into_phrase_token_groups(tokens: list[str]) -> list[list[str]]:
    total = len(tokens)
    if total == 0:
        return []

    @functools.lru_cache(maxsize=None)
    def solve(start: int) -> tuple[int, tuple[tuple[str, ...], ...]]:
        remaining = total - start
        if remaining == 0:
            return 0, ()

        best_score = -10**9
        best_groups: tuple[tuple[str, ...], ...] = ()

        for size in range(MIN_PHRASE_WORDS, MAX_PHRASE_WORDS + 1):
            end = start + size
            if end > total:
                continue
            tail = total - end
            if tail and tail < MIN_PHRASE_WORDS:
                continue

            current_tokens = tokens[start:end]
            current_score = score_phrase(current_tokens, tokens[end] if end < total else None, end == total)
            rest_score, rest_groups = solve(end)
            candidate_score = current_score + rest_score
            if candidate_score > best_score:
                best_score = candidate_score
                best_groups = (tuple(current_tokens),) + rest_groups

        if best_groups:
            return best_score, best_groups

        fallback = tuple(tokens[start:total])
        return score_phrase(list(fallback), None, True) - 500, (fallback,)

    _, groups = solve(0)
    return [list(group) for group in groups]


def score_line_split(first: list[str], second: list[str]) -> int:
    score = 100
    first_text = join_tokens(first)
    second_text = join_tokens(second)

    for words, text in ((first, first_text), (second, second_text)):
        if not words:
            return -10_000
        score -= abs(len(words) - len(second if words is first else first))
        if len(words) > MAX_LINE_WORDS:
            score -= (len(words) - MAX_LINE_WORDS) * 40
        else:
            score += 8
        if len(text) > MAX_LINE_CHARS:
            score -= (len(text) - MAX_LINE_CHARS) * 3
        else:
            score += 8

    score -= abs(len(first_text) - len(second_text))
    return score


def split_phrase_lines(tokens: list[str]) -> list[str]:
    phrase_text = join_tokens(tokens)
    if len(tokens) <= MAX_LINE_WORDS and len(phrase_text) <= MAX_LINE_CHARS:
        return [phrase_text]

    best_lines: list[str] | None = None
    best_score = -10**9
    for cut in range(1, len(tokens)):
        first = tokens[:cut]
        second = tokens[cut:]
        score = score_line_split(first, second)
        if score > best_score:
            best_score = score
            best_lines = [join_tokens(first), join_tokens(second)]

    return best_lines or [phrase_text]


def build_phrase_cues(text: str, duration_ms: int) -> list[dict[str, Any]]:
    tokens = tokenize_text(text)
    phrase_groups = split_into_phrase_token_groups(tokens)
    if not phrase_groups:
        return []

    weights = [max(1, len(join_tokens(group).replace(' ', ''))) for group in phrase_groups]
    total_weight = sum(weights)
    running_ms = 0
    phrases: list[dict[str, Any]] = []

    for index, (group, weight) in enumerate(zip(phrase_groups, weights), start=1):
        is_last = index == len(phrase_groups)
        start_ms = running_ms
        if is_last:
            end_ms = max(start_ms + 1, duration_ms)
        else:
            allocated = int(round(duration_ms * (weight / total_weight)))
            end_ms = min(duration_ms, max(start_ms + 1, start_ms + allocated))
        running_ms = end_ms

        lines = split_phrase_lines(group)
        phrase_text = join_tokens(group)
        phrases.append({
            'phraseIndex': index,
            'text': phrase_text,
            'lines': lines,
            'startMs': start_ms,
            'endMs': end_ms,
            'wordCount': len(group),
            'lineCount': len(lines),
            'charCount': len(phrase_text),
        })

    if phrases:
        phrases[-1]['endMs'] = max(phrases[-1]['startMs'] + 1, duration_ms)

    return phrases


def main() -> int:
    parser = argparse.ArgumentParser(description='Build phrase-level caption timeline from canonical spokenText.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    scene_plan = load_json(pipeline_dir / 'scene_plan.json')
    tts_manifest = load_json(pipeline_dir / 'tts_manifest.json')

    scene_plan_by_id = {scene['sceneId']: scene for scene in scene_plan['scenes']}

    scene_outputs = []
    captions_dir = pipeline_dir / 'captions'
    captions_dir.mkdir(parents=True, exist_ok=True)

    for item in tts_manifest['scenes']:
        scene = scene_plan_by_id[item['sceneId']]
        spoken_text = normalize_text(scene.get('spokenText') or item.get('text') or '')
        phrases = build_phrase_cues(spoken_text, int(item['durationMs']))
        scene_payload = {
            'sceneId': item['sceneId'],
            'voiceFile': item['voiceFile'],
            'subtitleFile': item['subtitleFile'],
            'mode': PHRASE_MODE,
            'sourceText': spoken_text,
            'phrases': phrases,
            'layout': {
                'maxLinesPerPhrase': 2,
                'maxWordsPerPhrase': MAX_PHRASE_WORDS,
                'maxWordsPerLine': MAX_LINE_WORDS,
                'maxCharsPerLine': MAX_LINE_CHARS,
            },
        }
        caption_path = captions_dir / f"{item['sceneId']}_caption.json"
        save_json(caption_path, scene_payload)
        scene_outputs.append({
            'sceneId': item['sceneId'],
            'captionFile': str(caption_path.relative_to(project_root)),
            'subtitleFile': item['subtitleFile'],
            'mode': PHRASE_MODE,
            'phraseCount': len(phrases),
        })

    timeline_payload = {
        'version': 1,
        'mode': PHRASE_MODE,
        'scenes': scene_outputs,
    }
    save_json(captions_dir / 'caption_timeline.json', timeline_payload)
    print(captions_dir / 'caption_timeline.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
