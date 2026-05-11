from __future__ import annotations

from typing import Any

PAGE_TYPE_TO_COMPONENT = {
    'hook_blast': 'HookBlastPage',
    'stat_spotlight': 'StatSpotlightPage',
    'comparison_split': 'ComparisonSplitPage',
    'timeline_flow': 'TimelineFlowPage',
    'quote_focus': 'QuoteFocusPage',
    'explainer_stack': 'ExplainerStackPage',
    'impact_matrix': 'ImpactMatrixPage',
    'takeaway_punch': 'TakeawayPunchPage',
}

ALLOWED_PAGE_TYPES = tuple(PAGE_TYPE_TO_COMPONENT.keys())
ALLOWED_MOTION_ENERGY = ('low', 'medium', 'high')
ALLOWED_MEDIA_STRATEGIES = ('kinetic_typography', 'data_card', 'split_compare', 'timeline_card', 'quote_card', 'icon_stack', 'matrix_grid', 'takeaway_card')
ALLOWED_TRANSITION_HINTS = ('signal_cut', 'signal_wipe', 'match_cut', 'hold_then_punch', 'timeline_sweep')
ALLOWED_FACT_SOURCE_TYPES = ('stat', 'quote', 'claim', 'context')
TEXT_LIMITS = {
    'headline': 52,
    'subheadline': 110,
    'bullet': 60,
    'quote': 160,
    'visualEmphasis': 32,
}

FALLBACK_MEDIA_STRATEGY_BY_PAGE_TYPE = {
    'hook_blast': 'kinetic_typography',
    'stat_spotlight': 'data_card',
    'comparison_split': 'split_compare',
    'timeline_flow': 'timeline_card',
    'quote_focus': 'quote_card',
    'explainer_stack': 'icon_stack',
    'impact_matrix': 'matrix_grid',
    'takeaway_punch': 'takeaway_card',
}

FALLBACK_TRANSITION_HINT_BY_PAGE_TYPE = {
    'hook_blast': 'signal_cut',
    'stat_spotlight': 'signal_wipe',
    'comparison_split': 'match_cut',
    'timeline_flow': 'timeline_sweep',
    'quote_focus': 'signal_wipe',
    'explainer_stack': 'signal_wipe',
    'impact_matrix': 'hold_then_punch',
    'takeaway_punch': 'hold_then_punch',
}


def _clean_text(value: Any, fallback: str = '') -> str:
    text = str(value or '').strip()
    return text if text else fallback.strip()


def _truncate_text(value: Any, limit: int, fallback: str = '') -> str:
    text = _clean_text(value, fallback)
    if len(text) <= limit:
        return text
    if limit <= 1:
        return text[:limit]
    return text[: limit - 1].rstrip() + '…'


def _extract_first_number_token(text: str) -> str:
    for token in text.replace(',', ' ').split():
        if any(char.isdigit() for char in token):
            return token.strip()
    return ''


def _extract_quote_text(scene: dict[str, Any]) -> str:
    for field in ('spokenText', 'contentSummary', 'screenText'):
        value = _clean_text(scene.get(field))
        if value and ('“' in value or '"' in value or 'nói' in value.lower() or 'cho biết' in value.lower()):
            return value
    return ''


def _clean_visual_emphasis(value: Any, fallback: str) -> list[str]:
    items: list[str] = []
    raw_items = value if isinstance(value, list) else [value]
    for raw in raw_items:
        text = _truncate_text(raw, TEXT_LIMITS['visualEmphasis'])
        if text:
            items.append(text)
    if items:
        return items[:3]
    fallback_text = _truncate_text(fallback, TEXT_LIMITS['visualEmphasis'])
    return [fallback_text] if fallback_text else []


def _clean_supporting_points(value: Any, fallback: str) -> list[str]:
    points: list[str] = []
    if isinstance(value, list):
        for item in value:
            text = _truncate_text(item, TEXT_LIMITS['bullet'])
            if text:
                points.append(text)
    elif value is not None:
        text = _truncate_text(value, TEXT_LIMITS['bullet'])
        if text:
            points.append(text)
    if points:
        return points[:4]
    fallback_text = _truncate_text(fallback, TEXT_LIMITS['bullet'])
    return [fallback_text] if fallback_text else []


def _build_fact_source_refs(scene: dict[str, Any], page_type: str, key_stat: str, quote_text: str) -> list[dict[str, str]]:
    fact_source = scene.get('factSource') if isinstance(scene.get('factSource'), dict) else {}
    claim_ids = fact_source.get('claimIds') if isinstance(fact_source.get('claimIds'), list) else []
    article_url = _clean_text(fact_source.get('articleUrl'))

    refs: list[dict[str, str]] = []
    for claim_id in claim_ids[:2]:
        claim_text = _clean_text(claim_id)
        if claim_text:
            refs.append({'type': 'claim', 'refId': claim_text, 'label': claim_text})

    if article_url:
        refs.append({'type': 'context', 'refId': article_url, 'label': article_url})

    if page_type == 'stat_spotlight' and key_stat:
        refs.insert(0, {'type': 'stat', 'refId': f"{scene.get('sceneId', 'scene')}:stat", 'label': key_stat})
    if page_type == 'quote_focus' and quote_text:
        refs.insert(0, {'type': 'quote', 'refId': f"{scene.get('sceneId', 'scene')}:quote", 'label': _truncate_text(quote_text, 48)})
    return refs


def infer_page_type(scene: dict[str, Any]) -> str:
    scene_type = _clean_text(scene.get('sceneType')).lower()
    purpose = _clean_text(scene.get('purpose')).lower()
    spoken = _clean_text(scene.get('spokenText'))
    summary = _clean_text(scene.get('contentSummary'))
    screen_text = _clean_text(scene.get('screenText'))
    combined = f'{spoken} {summary} {screen_text}'.lower()

    if scene_type == 'hook':
        return 'hook_blast'
    if scene_type in {'summary', 'ending', 'cta'} or purpose in {'closing', 'cta'}:
        return 'takeaway_punch'
    if any(token in combined for token in ('timeline', 'mốc', 'trước đó', 'sau đó', 'diễn biến', 'tuần tới', 'hôm nay', 'năm')):
        return 'timeline_flow'
    if any(token in combined for token in ('trích dẫn', 'phát biểu', 'nói rằng', 'cho biết', 'theo lời', '"', '“')):
        return 'quote_focus'
    if any(token in combined for token in ('so với', 'trong khi', 'nhưng', 'đối đầu', 'so sánh', 'versus', 'vs')):
        return 'comparison_split'
    if scene_type in {'important'} or purpose in {'payoff', 'consequence', 'impact'}:
        return 'impact_matrix'
    if any(token in combined for token in ('tỷ', 'triệu', '%', 'phần trăm', 'doanh thu', 'revenue', 'usd', 'đô', '$')):
        return 'stat_spotlight'
    return 'explainer_stack'


def build_page_from_scene(scene: dict[str, Any], duration_ms: int | None = None) -> dict[str, Any]:
    page_type = infer_page_type(scene)
    source_scene_id = _clean_text(scene.get('sceneId'))
    duration_hint_ms = int(duration_ms or scene.get('duration', {}).get('estimatedDurationMs') or 0)
    duration_hint_ms = max(1000, duration_hint_ms)
    visual_role = _clean_text(scene.get('visualPlan', {}).get('role'), 'story_signal')

    headline = _truncate_text(scene.get('screenText'), TEXT_LIMITS['headline'], _clean_text(scene.get('contentSummary')))
    subheadline = _truncate_text(scene.get('contentSummary'), TEXT_LIMITS['subheadline'], _clean_text(scene.get('spokenText')))
    quote_text = _truncate_text(_extract_quote_text(scene), TEXT_LIMITS['quote'])
    key_stat = ''
    if page_type == 'stat_spotlight':
        key_stat = _extract_first_number_token(f"{headline} {subheadline}") or headline

    motion_energy = 'high' if page_type in {'hook_blast', 'impact_matrix', 'takeaway_punch', 'comparison_split'} else 'medium'
    page = {
        'pageId': f"page_{int(scene.get('sceneIndex', 0)):03d}",
        'sourceSceneId': source_scene_id,
        'pageType': page_type,
        'durationHintMs': duration_hint_ms,
        'timingWeight': 1.0,
        'headline': headline,
        'subheadline': subheadline,
        'supportingPoints': _clean_supporting_points(scene.get('altHeadlineOptions'), _clean_text(scene.get('spokenText'))),
        'keyStat': key_stat,
        'quoteText': quote_text if page_type == 'quote_focus' else '',
        'visualEmphasis': _clean_visual_emphasis(visual_role, visual_role),
        'motionEnergy': motion_energy,
        'transitionHint': FALLBACK_TRANSITION_HINT_BY_PAGE_TYPE[page_type],
        'mediaStrategy': FALLBACK_MEDIA_STRATEGY_BY_PAGE_TYPE[page_type],
        'factSourceRefs': [],
    }
    page['factSourceRefs'] = _build_fact_source_refs(scene, page_type, page['keyStat'], page['quoteText'])
    return page


def build_fallback_page_plan(scene_plan: dict[str, Any], tts_manifest: dict[str, Any] | None = None) -> dict[str, Any]:
    tts_by_scene = {}
    if tts_manifest:
        tts_by_scene = {item['sceneId']: int(item['durationMs']) for item in tts_manifest.get('scenes', [])}
    pages = [build_page_from_scene(scene, tts_by_scene.get(scene['sceneId'])) for scene in scene_plan.get('scenes', [])]
    return {
        'version': 1,
        'planner': {
            'type': 'page_plan_fallback',
            'source': 'heuristic_scene_mapping',
        },
        'pages': pages,
    }


def apply_mmx_page_updates(page_plan: dict[str, Any], mmx_payload: dict[str, Any]) -> dict[str, Any]:
    from scene_planner.page_plan_validate import normalize_page_plan

    updates = {
        str(page.get('pageId')): page
        for page in mmx_payload.get('pages', [])
        if isinstance(page, dict) and str(page.get('pageId', '')).strip()
    }
    updated_pages = []
    for page in page_plan.get('pages', []):
        merged = dict(page)
        candidate = updates.get(page.get('pageId'))
        if candidate:
            merged.update(candidate)
            merged['sourceSceneId'] = page['sourceSceneId']
            merged['pageId'] = page['pageId']
        updated_pages.append(merged)
    updated = dict(page_plan)
    updated['pages'] = updated_pages
    return normalize_page_plan(updated)


def validate_page_plan(page_plan: dict[str, Any], scene_plan: dict[str, Any]) -> dict[str, Any]:
    from scene_planner.page_plan_validate import validate_page_plan_contract

    return validate_page_plan_contract(page_plan, scene_plan)


def compile_render_plan(*args: Any, **kwargs: Any) -> dict[str, Any]:
    from scene_planner.render_plan import compile_render_plan as _compile_render_plan

    return _compile_render_plan(*args, **kwargs)
