"""Shared constants for Scene Planner MVP editorial rollout."""

from __future__ import annotations

ALLOWED_PLANNER_MODES = (
    'heuristic',
    'mmx',
    'heuristic_editorial',
    'mmx_editorial',
)

DEFAULT_PLANNER_MODE = 'mmx_editorial'

SCENE_COUNT_RULES = {
    'minScenes': 8,
    'maxScenes': 10,
    'preferredScenes': 9,
}

DURATION_RULES = {
    'hookMaxMs': 5000,
    'typicalSceneMinMs': 3000,
    'typicalSceneMaxMs': 6000,
    'hardSceneMaxMs': 8000,
}

DEFAULT_PAUSE_AFTER_MS = {
    'hook': 120,
    'setup': 180,
    'news': 180,
    'explain': 180,
    'evidence': 180,
    'contradiction': 200,
    'important': 260,
    'payoff': 300,
    'summary': 220,
    'ending': 220,
    'cta': 180,
}

DEFAULT_CAPTION_PLAN = {
    'mode': 'phrase_highlight',
    'display': 'phrase',
    'maxLines': 2,
    'maxWordsPerLine': 6,
    'position': 'bottom_center',
    'style': 'bold_white_with_shadow',
    'highlightMode': 'current_phrase',
}

ALLOWED_VISUAL_PLAN_TYPES = (
    'text_plus_background',
    'headline_card',
    'text_panel',
    'highlight_card',
    'summary_card',
    'cta_card',
)

LEGACY_SCENE_PLAN_REQUIRED_FIELDS = (
    'sceneId',
    'sceneIndex',
    'sceneType',
    'purpose',
    'contentSummary',
    'spokenText',
    'screenText',
    'duration',
    'tts',
    'captionPlan',
    'visualPlan',
    'audioPolicy',
)

CAPTION_PLAN_REQUIRED_FIELDS = (
    'mode',
    'display',
    'maxLines',
    'maxWordsPerLine',
    'position',
    'style',
    'highlightMode',
)

VISUAL_PLAN_REQUIRED_FIELDS = (
    'role',
    'type',
    'sourceMode',
    'importance',
)

AUDIO_POLICY_REQUIRED_FIELDS = (
    'selectorSceneType',
    'targetMoods',
    'needHighlightSfx',
    'allowAmbience',
)

EDITORIAL_METADATA_FIELDS = (
    'retentionRole',
    'retentionGoal',
    'emotionTarget',
    'visualBeatEveryMs',
    'patternInterrupt',
    'energyCurve',
    'headlineStrength',
    'CTAOpportunity',
    'factSource',
)

SCENE_PLAN_V2_REQUIRED_FIELDS = (
    'version',
    'videoInputRef',
    'storyArc',
    'coreConflict',
    'scenes',
)

SCENE_PLAN_V2_SCENE_REQUIRED_FIELDS = (
    'sceneId',
    'sceneIndex',
    'beatType',
    'sceneType',
    'purpose',
    'contentSummary',
    'spokenText',
    'screenText',
    'altHeadlineOptions',
    'emotionTarget',
    'retentionGoal',
    'duration',
    'tts',
    'captionPlan',
    'visualPlan',
    'audioPolicy',
    'retentionRole',
    'visualBeatEveryMs',
    'patternInterrupt',
    'energyCurve',
    'headlineStrength',
    'CTAOpportunity',
    'factSource',
)

BEAT_TYPE_ORDER_BY_SCENE_COUNT = {
    8: ('hook', 'setup', 'escalation', 'evidence', 'contradiction', 'twist', 'payoff', 'ending'),
    9: ('hook', 'setup', 'escalation', 'evidence', 'contradiction', 'twist', 'implication', 'payoff', 'ending'),
    10: ('hook', 'setup', 'escalation', 'evidence', 'contradiction', 'evidence', 'twist', 'implication', 'payoff', 'ending'),
}

BEAT_TO_SCENE_TYPE = {
    'hook': 'hook',
    'setup': 'news',
    'escalation': 'explain',
    'evidence': 'explain',
    'contradiction': 'important',
    'twist': 'important',
    'implication': 'explain',
    'payoff': 'important',
    'ending': 'summary',
}

BEAT_TO_VISUAL = {
    'hook': {'role': 'headline_hook', 'type': 'text_plus_background', 'sourceMode': 'graphic_background', 'importance': 'high'},
    'setup': {'role': 'news_context', 'type': 'headline_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
    'escalation': {'role': 'explainer_card', 'type': 'text_panel', 'sourceMode': 'graphic_background', 'importance': 'medium'},
    'evidence': {'role': 'evidence_card', 'type': 'text_panel', 'sourceMode': 'graphic_background', 'importance': 'medium'},
    'contradiction': {'role': 'key_takeaway', 'type': 'highlight_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
    'twist': {'role': 'key_takeaway', 'type': 'highlight_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
    'implication': {'role': 'implication_card', 'type': 'text_panel', 'sourceMode': 'graphic_background', 'importance': 'medium'},
    'payoff': {'role': 'payoff_card', 'type': 'highlight_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
    'ending': {'role': 'summary_wrapup', 'type': 'summary_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
}

BEAT_TO_AUDIO_POLICY = {
    'hook': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'clean', 'tense'], 'needHighlightSfx': True, 'allowAmbience': False},
    'setup': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'clean'], 'needHighlightSfx': False, 'allowAmbience': False},
    'escalation': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'clean', 'rising'], 'needHighlightSfx': False, 'allowAmbience': False},
    'evidence': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'clean'], 'needHighlightSfx': False, 'allowAmbience': False},
    'contradiction': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'sharp'], 'needHighlightSfx': True, 'allowAmbience': False},
    'twist': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'sharp'], 'needHighlightSfx': True, 'allowAmbience': False},
    'implication': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'clean'], 'needHighlightSfx': False, 'allowAmbience': False},
    'payoff': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'impact'], 'needHighlightSfx': True, 'allowAmbience': False},
    'ending': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern', 'clean'], 'needHighlightSfx': False, 'allowAmbience': False},
}

BEAT_TO_TTS = {
    'hook': {'voiceStyle': 'urgent_clean', 'speed': 1.05, 'emotion': 'curious', 'energy': 'high', 'pauseAfterMs': 120},
    'setup': {'voiceStyle': 'neutral_professional', 'speed': 0.99, 'emotion': 'neutral_professional', 'energy': 'medium', 'pauseAfterMs': 180},
    'escalation': {'voiceStyle': 'concise_explain', 'speed': 1.0, 'emotion': 'focused', 'energy': 'medium', 'pauseAfterMs': 180},
    'evidence': {'voiceStyle': 'concise_explain', 'speed': 0.98, 'emotion': 'focused', 'energy': 'medium', 'pauseAfterMs': 180},
    'contradiction': {'voiceStyle': 'sharp_focus', 'speed': 1.0, 'emotion': 'serious', 'energy': 'high', 'pauseAfterMs': 200},
    'twist': {'voiceStyle': 'sharp_focus', 'speed': 1.02, 'emotion': 'surprised', 'energy': 'high', 'pauseAfterMs': 220},
    'implication': {'voiceStyle': 'concise_explain', 'speed': 0.98, 'emotion': 'serious', 'energy': 'medium', 'pauseAfterMs': 200},
    'payoff': {'voiceStyle': 'sharp_focus', 'speed': 0.99, 'emotion': 'firm', 'energy': 'high', 'pauseAfterMs': 300},
    'ending': {'voiceStyle': 'warm_confident', 'speed': 0.97, 'emotion': 'warm_confident', 'energy': 'medium', 'pauseAfterMs': 220},
}

BEAT_TO_RETENTION = {
    'hook': {'retentionRole': 'hook', 'retentionGoal': 'make viewer stop scrolling', 'emotionTarget': 'curiosity', 'visualBeatEveryMs': 2200, 'patternInterrupt': 'bold_claim_open', 'energyCurve': 'high_open', 'headlineStrength': 'max', 'CTAOpportunity': False},
    'setup': {'retentionRole': 'context', 'retentionGoal': 'orient the viewer fast', 'emotionTarget': 'clarity', 'visualBeatEveryMs': 3000, 'patternInterrupt': 'topic_frame', 'energyCurve': 'steady', 'headlineStrength': 'medium', 'CTAOpportunity': False},
    'escalation': {'retentionRole': 'tension_build', 'retentionGoal': 'increase stakes', 'emotionTarget': 'tension', 'visualBeatEveryMs': 2600, 'patternInterrupt': 'question_turn', 'energyCurve': 'rising', 'headlineStrength': 'medium', 'CTAOpportunity': False},
    'evidence': {'retentionRole': 'proof', 'retentionGoal': 'support the claim', 'emotionTarget': 'credibility', 'visualBeatEveryMs': 2800, 'patternInterrupt': 'specific_fact', 'energyCurve': 'steady', 'headlineStrength': 'medium', 'CTAOpportunity': False},
    'contradiction': {'retentionRole': 'conflict', 'retentionGoal': 'surface contradiction', 'emotionTarget': 'shock', 'visualBeatEveryMs': 2400, 'patternInterrupt': 'contrast_reveal', 'energyCurve': 'spike', 'headlineStrength': 'high', 'CTAOpportunity': False},
    'twist': {'retentionRole': 'turn', 'retentionGoal': 'deliver the twist', 'emotionTarget': 'surprise', 'visualBeatEveryMs': 2200, 'patternInterrupt': 'reversal', 'energyCurve': 'spike', 'headlineStrength': 'high', 'CTAOpportunity': False},
    'implication': {'retentionRole': 'meaning', 'retentionGoal': 'explain why it matters', 'emotionTarget': 'concern', 'visualBeatEveryMs': 2800, 'patternInterrupt': 'why_it_matters', 'energyCurve': 'steady', 'headlineStrength': 'medium', 'CTAOpportunity': False},
    'payoff': {'retentionRole': 'payoff', 'retentionGoal': 'land the biggest point', 'emotionTarget': 'impact', 'visualBeatEveryMs': 2200, 'patternInterrupt': 'punchline_fact', 'energyCurve': 'peak', 'headlineStrength': 'high', 'CTAOpportunity': False},
    'ending': {'retentionRole': 'wrap', 'retentionGoal': 'leave a memorable takeaway', 'emotionTarget': 'reflection', 'visualBeatEveryMs': 3200, 'patternInterrupt': 'closing_takeaway', 'energyCurve': 'resolve', 'headlineStrength': 'medium', 'CTAOpportunity': True},
}

VI_STOPWORDS = {
    'và', 'là', 'của', 'cho', 'một', 'những', 'đang', 'này', 'đó', 'khi', 'thì', 'rằng', 'liệu',
    'không', 'nhưng', 'với', 'trong', 'giữa', 'về', 'có', 'đến', 'được', 'ai', 'ông', 'bà', 'đây',
    'mới', 'đặt', 'ra', 'hỏi', 'nếu', 'hay', 'tại', 'vì', 'theo', 'sau', 'đã', 'sẽ', 'vẫn', 'một',
}
