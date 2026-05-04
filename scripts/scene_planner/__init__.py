"""Scene planner package for editorial planning layers.

Phase 7.1 / 7.2 adds shared constants and planner-mode scaffolding.
Later phases will populate claim extraction, story beats, editorial
scene compilation, and validation modules under this package.
"""

from .constants import (
    ALLOWED_PLANNER_MODES,
    ALLOWED_VISUAL_PLAN_TYPES,
    AUDIO_POLICY_REQUIRED_FIELDS,
    CAPTION_PLAN_REQUIRED_FIELDS,
    DEFAULT_CAPTION_PLAN,
    DEFAULT_PAUSE_AFTER_MS,
    DEFAULT_PLANNER_MODE,
    DURATION_RULES,
    EDITORIAL_METADATA_FIELDS,
    LEGACY_SCENE_PLAN_REQUIRED_FIELDS,
    SCENE_COUNT_RULES,
    VISUAL_PLAN_REQUIRED_FIELDS,
)

__all__ = [
    'ALLOWED_PLANNER_MODES',
    'ALLOWED_VISUAL_PLAN_TYPES',
    'AUDIO_POLICY_REQUIRED_FIELDS',
    'CAPTION_PLAN_REQUIRED_FIELDS',
    'DEFAULT_CAPTION_PLAN',
    'DEFAULT_PAUSE_AFTER_MS',
    'DEFAULT_PLANNER_MODE',
    'DURATION_RULES',
    'EDITORIAL_METADATA_FIELDS',
    'LEGACY_SCENE_PLAN_REQUIRED_FIELDS',
    'SCENE_COUNT_RULES',
    'VISUAL_PLAN_REQUIRED_FIELDS',
]
