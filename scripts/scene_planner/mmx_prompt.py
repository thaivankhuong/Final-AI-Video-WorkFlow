from __future__ import annotations

import json
from typing import Any


def build_mmx_editorial_prompt(
    *,
    video_input: dict[str, Any],
    claim_units: dict[str, Any],
    story_beats: dict[str, Any],
    fallback_scene_plan_v2: dict[str, Any],
) -> str:
    instruction = {
        'role': 'You are a Vietnamese short-form AI news editor. Rewrite the current article into a retention-first scene plan.',
        'goal': (
            'Return a stronger editorial plan for the current article only. '
            'Use the provided claims and beats as structured guidance. Output JSON only.'
        ),
        'architecture_principles': [
            'No hardcoded article-specific logic. Everything must come from the current input article and claims.',
            'MMX is the primary content generator for storyArc, coreConflict, story beats framing, spokenText, screenText, altHeadlineOptions, emotionTarget, and retentionGoal.',
            'Preserve factual accuracy. Do not invent facts outside the provided title, summary, narration segments, and claim units.',
        ],
        'output_schema': {
            'top_level_required': ['version', 'videoInputRef', 'storyArc', 'coreConflict', 'scenes'],
            'storyArc_required': ['headline', 'sceneCount', 'arcBeats'],
            'scene_required': [
                'sceneId', 'sceneIndex', 'beatType', 'sceneType', 'purpose', 'contentSummary',
                'spokenText', 'screenText', 'altHeadlineOptions', 'emotionTarget', 'retentionGoal',
                'duration', 'tts', 'captionPlan', 'visualPlan', 'audioPolicy', 'retentionRole',
                'visualBeatEveryMs', 'patternInterrupt', 'energyCurve', 'headlineStrength',
                'CTAOpportunity', 'factSource'
            ],
        },
        'hard_rules': [
            'Return one valid JSON object only. No markdown. No explanation.',
            'Set version to 2.',
            'videoInputRef must stay video_input.json.',
            'Keep exactly 8-10 scenes, matching a coherent short-form story arc.',
            'Scene 1 must be a hook and duration.estimatedDurationMs <= 5000.',
            'Other scenes should usually land in the 3000-6000 ms range. Hard max 8000 ms.',
            'spokenText must sound like natural spoken Vietnamese, not article prose.',
            'screenText must be a punchy headline, max 2 lines, max 6 words per line.',
            'altHeadlineOptions must be a list of 2-3 concise alternatives.',
            'visualPlan.type must be one of: text_plus_background, headline_card, text_panel, highlight_card, summary_card, cta_card.',
            'captionPlan.maxLines must stay 2 and captionPlan.maxWordsPerLine must stay 6.',
            'factSource.claimIds must reference provided claim ids only.',
            'Use the current article only. Do not include outside knowledge, brand stereotypes, or hardcoded topic templates.',
        ],
        'editorial_objectives': [
            'Build a clear storyArc from the current article.',
            'State a concise coreConflict.',
            'Give each scene a distinct beat role with minimal overlap.',
            'Use spokenText to move the story forward scene by scene.',
            'Use screenText and altHeadlineOptions to create scroll-stopping but factual headlines.',
        ],
        'inputs': {
            'video_input': video_input,
            'claim_units': claim_units,
            'story_beats': story_beats,
            'generic_fallback_scene_plan_v2': fallback_scene_plan_v2,
        },
    }
    return json.dumps(instruction, ensure_ascii=False)


def build_mmx_narration_prompt(
    *,
    video_input: dict[str, Any],
    scene_plan_v2: dict[str, Any],
) -> str:
    instruction = {
        'role': 'You are a Vietnamese narration editor for short AI news videos.',
        'goal': (
            'Rewrite only the narration-related fields for the provided scenes so they sound natural, cohesive, and human-spoken. '
            'Keep the existing scene order, factual meaning, and pacing intent.'
        ),
        'hard_rules': [
            'Return one valid JSON object only. No markdown. No explanation.',
            'Output schema: {"scenes": [{"sceneId", "contentSummary", "spokenText", "screenText", "altHeadlineOptions"}]}.',
            'Return exactly one item per provided sceneId and keep the same sceneId values.',
            'Write in natural spoken Vietnamese.',
            'Avoid repetitive openers like "Đáng chú ý là", "Nói cách khác", "Điều đáng nói là" unless truly necessary.',
            'Do not sound like bullet points glued together.',
            'Do not invent facts outside the provided article, narration segments, and current scene plan.',
            'contentSummary should stay factual and concise.',
            'spokenText should be smooth for TTS and move naturally from scene to scene.',
            'screenText must stay punchy, factual, and fit within 2 lines, max 6 words per line.',
            'altHeadlineOptions must be a non-empty list of concise alternatives.',
        ],
        'editorial_objectives': [
            'Create continuity across adjacent scenes.',
            'Preserve the strongest facts from each scene.',
            'Reduce mechanical phrasing and summary-style artifacts.',
            'Keep each scene distinct while still feeling part of one flowing narration.',
        ],
        'inputs': {
            'article': video_input.get('article', {}),
            'narrationSegments': video_input.get('narration', {}).get('segments', []),
            'scenePlanV2': scene_plan_v2,
        },
    }
    return json.dumps(instruction, ensure_ascii=False)


def build_mmx_page_plan_prompt(
    *,
    video_input: dict[str, Any],
    scene_plan_v2: dict[str, Any],
    scene_plan: dict[str, Any],
    fallback_page_plan: dict[str, Any],
) -> str:
    instruction = {
        'role': 'You are a page planner for premium Vietnamese AI news shorts.',
        'goal': (
            'Choose the strongest visual page type for each scene and return page-level content blocks that feel dynamic, editorial, and aligned with the narration. '
            'Output JSON only.'
        ),
        'hard_rules': [
            'Return one valid JSON object only. No markdown. No explanation.',
            'Output schema: {"pages": [{"pageId", "sourceSceneId", "pageType", "headline", "subheadline", "supportingPoints", "keyStat", "quoteText", "visualEmphasis", "motionEnergy", "transitionHint", "mediaStrategy", "factSourceRefs"}]}.',
            'Return exactly one item per provided pageId and keep pageId/sourceSceneId unchanged.',
            'Allowed pageType values: hook_blast, stat_spotlight, comparison_split, timeline_flow, quote_focus, explainer_stack, impact_matrix, takeaway_punch.',
            'Use only mediaStrategy values that match the selected page type from the fallback plan unless a stronger allowed mapping is obvious.',
            'Do not invent facts, numbers, quotes, or claims.',
            'headline max 52 chars; subheadline max 110 chars; supportingPoints max 60 chars each; quoteText max 160 chars; visualEmphasis max 32 chars each.',
            'supportingPoints should contain at most 4 concise on-screen bullets; visualEmphasis should contain at most 3 short tokens.',
            'motionEnergy must be one of: low, medium, high.',
        ],
        'editorial_objectives': [
            'Make different stories produce noticeably different page grammars.',
            'Use stat_spotlight when a concrete number deserves emphasis.',
            'Use comparison_split when the scene contains contrast or conflict.',
            'Use impact_matrix when the point should land with urgency, stakes, or consequence.',
            'Use takeaway_punch for final scenes that need a strong payoff.',
        ],
        'inputs': {
            'article': video_input.get('article', {}),
            'scenePlanV2': scene_plan_v2,
            'scenePlan': scene_plan,
            'fallbackPagePlan': fallback_page_plan,
        },
    }
    return json.dumps(instruction, ensure_ascii=False)
