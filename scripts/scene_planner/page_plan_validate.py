from __future__ import annotations

from typing import Any

from scene_planner.page_plan import (
    ALLOWED_FACT_SOURCE_TYPES,
    ALLOWED_MEDIA_STRATEGIES,
    ALLOWED_MOTION_ENERGY,
    ALLOWED_PAGE_TYPES,
    ALLOWED_TRANSITION_HINTS,
    TEXT_LIMITS,
    build_fallback_page_plan,
)

LEGACY_PAGE_TYPE_ALIASES = {
    'impact_card': 'impact_matrix',
    'summary_punch': 'takeaway_punch',
}


def _clean_text(value: Any, fallback: str = '') -> str:
    text = str(value or '').strip()
    return text if text else fallback.strip()


def _truncate_text(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    if limit <= 1:
        return text[:limit]
    return text[: limit - 1].rstrip() + '…'


def _normalize_points(value: Any) -> list[str]:
    points: list[str] = []
    if isinstance(value, list):
        source = value
    elif value is None:
        source = []
    else:
        source = [value]
    for item in source:
        text = _clean_text(item)
        if text:
            points.append(_truncate_text(text, TEXT_LIMITS['bullet']))
    return points[:4]


def _normalize_emphasis(value: Any) -> list[str]:
    items: list[str] = []
    if isinstance(value, list):
        source = value
    elif value is None:
        source = []
    else:
        source = [value]
    for item in source:
        text = _clean_text(item)
        if text:
            items.append(_truncate_text(text, TEXT_LIMITS['visualEmphasis']))
    return items[:3]


def _normalize_fact_refs(value: Any) -> list[dict[str, str]]:
    refs: list[dict[str, str]] = []
    if not isinstance(value, list):
        return refs
    for item in value:
        if not isinstance(item, dict):
            continue
        ref_type = _clean_text(item.get('type')).lower()
        ref_id = _clean_text(item.get('refId'))
        label = _clean_text(item.get('label'))
        if ref_type and ref_id and label:
            refs.append({'type': ref_type, 'refId': ref_id, 'label': label})
    return refs


def normalize_page(page: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(page)
    normalized['pageId'] = _clean_text(page.get('pageId'))
    normalized['sourceSceneId'] = _clean_text(page.get('sourceSceneId'))
    raw_page_type = _clean_text(page.get('pageType')).lower()
    normalized['pageType'] = LEGACY_PAGE_TYPE_ALIASES.get(raw_page_type, raw_page_type)
    normalized['durationHintMs'] = max(1000, int(page.get('durationHintMs') or page.get('durationMs') or 0))
    try:
        normalized['timingWeight'] = float(page.get('timingWeight') or 1.0)
    except (TypeError, ValueError):
        normalized['timingWeight'] = 1.0
    normalized['headline'] = _truncate_text(_clean_text(page.get('headline')), TEXT_LIMITS['headline'])
    normalized['subheadline'] = _truncate_text(_clean_text(page.get('subheadline')), TEXT_LIMITS['subheadline'])
    normalized['supportingPoints'] = _normalize_points(page.get('supportingPoints'))
    normalized['keyStat'] = _clean_text(page.get('keyStat'))
    normalized['quoteText'] = _truncate_text(_clean_text(page.get('quoteText')), TEXT_LIMITS['quote'])
    normalized['visualEmphasis'] = _normalize_emphasis(page.get('visualEmphasis'))
    normalized['motionEnergy'] = _clean_text(page.get('motionEnergy'), 'medium').lower()
    normalized['transitionHint'] = _clean_text(page.get('transitionHint'))
    normalized['mediaStrategy'] = _clean_text(page.get('mediaStrategy'))
    normalized['factSourceRefs'] = _normalize_fact_refs(page.get('factSourceRefs'))
    return normalized


def normalize_page_plan(page_plan: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(page_plan)
    normalized['version'] = int(page_plan.get('version') or 1)
    normalized['planner'] = dict(page_plan.get('planner') or {})
    normalized['pages'] = [normalize_page(page) for page in page_plan.get('pages', []) if isinstance(page, dict)]
    return normalized


def _has_fact_ref_type(page: dict[str, Any], ref_type: str) -> bool:
    return any(ref.get('type') == ref_type for ref in page.get('factSourceRefs', []))


def validate_page_plan_contract(page_plan: dict[str, Any], scene_plan: dict[str, Any]) -> dict[str, Any]:
    normalized = normalize_page_plan(page_plan)
    errors: list[str] = []
    warnings: list[str] = []
    overflows_normalized: list[str] = []

    scene_ids = {scene['sceneId'] for scene in scene_plan.get('scenes', [])}
    page_ids: set[str] = set()

    if not normalized.get('pages'):
        warnings.append('page plan has no pages')

    for index, page in enumerate(normalized.get('pages', []), start=1):
        page_id = page.get('pageId') or f'page_{index:03d}'
        if page_id in page_ids:
            errors.append(f'{page_id}: duplicate pageId')
        page_ids.add(page_id)

        if page.get('sourceSceneId') not in scene_ids:
            errors.append(f'{page_id}: sourceSceneId is missing or unknown')

        page_type = page.get('pageType')
        if page_type not in ALLOWED_PAGE_TYPES:
            errors.append(f'{page_id}: unsupported pageType={page_type}')

        if page.get('durationHintMs', 0) <= 0:
            errors.append(f'{page_id}: durationHintMs must be positive')
        if page.get('timingWeight', 0) <= 0:
            errors.append(f'{page_id}: timingWeight must be positive')

        if page.get('motionEnergy') not in ALLOWED_MOTION_ENERGY:
            errors.append(f"{page_id}: invalid motionEnergy={page.get('motionEnergy')}")
        if page.get('mediaStrategy') not in ALLOWED_MEDIA_STRATEGIES:
            errors.append(f"{page_id}: invalid mediaStrategy={page.get('mediaStrategy')}")
        if page.get('transitionHint') and page.get('transitionHint') not in ALLOWED_TRANSITION_HINTS:
            errors.append(f"{page_id}: invalid transitionHint={page.get('transitionHint')}")

        for ref in page.get('factSourceRefs', []):
            if ref.get('type') not in ALLOWED_FACT_SOURCE_TYPES:
                errors.append(f"{page_id}: invalid factSourceRefs type={ref.get('type')}")

        headline = page.get('headline', '')
        subheadline = page.get('subheadline', '')
        quote_text = page.get('quoteText', '')

        if not headline:
            errors.append(f'{page_id}: headline is required')
        if len(headline) > TEXT_LIMITS['headline']:
            errors.append(f'{page_id}: headline exceeds {TEXT_LIMITS["headline"]} chars')
        if len(subheadline) > TEXT_LIMITS['subheadline']:
            errors.append(f'{page_id}: subheadline exceeds {TEXT_LIMITS["subheadline"]} chars')
        if len(quote_text) > TEXT_LIMITS['quote']:
            errors.append(f'{page_id}: quoteText exceeds {TEXT_LIMITS["quote"]} chars')

        for bullet in page.get('supportingPoints', []):
            if len(bullet) > TEXT_LIMITS['bullet']:
                errors.append(f'{page_id}: supportingPoints item exceeds {TEXT_LIMITS["bullet"]} chars')
        for emphasis in page.get('visualEmphasis', []):
            if len(emphasis) > TEXT_LIMITS['visualEmphasis']:
                errors.append(f'{page_id}: visualEmphasis item exceeds {TEXT_LIMITS["visualEmphasis"]} chars')

        original_page = next((item for item in page_plan.get('pages', []) if isinstance(item, dict) and _clean_text(item.get('pageId')) == page_id), None)
        if isinstance(original_page, dict):
            if len(_clean_text(original_page.get('headline'))) > TEXT_LIMITS['headline']:
                overflows_normalized.append(f'{page_id}: headline normalized before validation')
            if len(_clean_text(original_page.get('subheadline'))) > TEXT_LIMITS['subheadline']:
                overflows_normalized.append(f'{page_id}: subheadline normalized before validation')
            for bullet in original_page.get('supportingPoints', []) if isinstance(original_page.get('supportingPoints'), list) else []:
                if len(_clean_text(bullet)) > TEXT_LIMITS['bullet']:
                    overflows_normalized.append(f'{page_id}: bullet normalized before validation')
                    break
            for emphasis in original_page.get('visualEmphasis', []) if isinstance(original_page.get('visualEmphasis'), list) else [original_page.get('visualEmphasis')]:
                if len(_clean_text(emphasis)) > TEXT_LIMITS['visualEmphasis']:
                    overflows_normalized.append(f'{page_id}: visualEmphasis normalized before validation')
                    break
            if len(_clean_text(original_page.get('quoteText'))) > TEXT_LIMITS['quote']:
                overflows_normalized.append(f'{page_id}: quoteText normalized before validation')

        if page_type == 'stat_spotlight':
            if not _clean_text(page.get('keyStat')):
                errors.append(f'{page_id}: keyStat is required for stat_spotlight')
            if not _has_fact_ref_type(page, 'stat'):
                errors.append(f'{page_id}: keyStat must have factSourceRefs type=stat')

        if page_type == 'quote_focus':
            if not quote_text:
                errors.append(f'{page_id}: quoteText is required for quote_focus')
            if not _has_fact_ref_type(page, 'quote'):
                errors.append(f'{page_id}: quote must have factSourceRefs type=quote')

    for note in overflows_normalized:
        if note not in warnings:
            warnings.append(note)

    return {
        'valid': not errors,
        'normalizedPagePlan': normalized,
        'errors': errors,
        'warnings': warnings,
    }


def validate_or_fallback_page_plan(page_plan: dict[str, Any], scene_plan: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    report = validate_page_plan_contract(page_plan, scene_plan)
    if report['errors']:
        fallback = build_fallback_page_plan(scene_plan)
        fallback_report = validate_page_plan_contract(fallback, scene_plan)
        fallback_report['warnings'] = list(fallback_report.get('warnings', [])) + [
            'invalid MMX output triggered deterministic fallback'
        ]
        return fallback_report['normalizedPagePlan'], fallback_report
    return report['normalizedPagePlan'], report
