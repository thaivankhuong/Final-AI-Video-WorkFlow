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
