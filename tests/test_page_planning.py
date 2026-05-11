import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / 'scripts'
BUILD_SCENE_PLAN_PATH = SCRIPTS_DIR / '02_build_scene_plan.py'
VISUAL_MANIFEST_PATH = SCRIPTS_DIR / '05_build_visual_manifest.py'

import sys
sys.path.insert(0, str(SCRIPTS_DIR))

build_spec = importlib.util.spec_from_file_location('build_scene_plan', BUILD_SCENE_PLAN_PATH)
build_scene_plan = importlib.util.module_from_spec(build_spec)
assert build_spec and build_spec.loader
build_spec.loader.exec_module(build_scene_plan)

visual_spec = importlib.util.spec_from_file_location('build_visual_manifest', VISUAL_MANIFEST_PATH)
build_visual_manifest = importlib.util.module_from_spec(visual_spec)
assert visual_spec and visual_spec.loader
visual_spec.loader.exec_module(build_visual_manifest)

from scene_planner.page_plan import build_fallback_page_plan, compile_render_plan, validate_page_plan


class PagePlanningTests(unittest.TestCase):
    def make_scene_plan(self) -> dict:
        return {
            'version': 1,
            'videoInputRef': 'video_input.json',
            'scenes': [
                {
                    'sceneId': 'scene_001',
                    'sceneIndex': 1,
                    'sceneType': 'hook',
                    'purpose': 'hook',
                    'contentSummary': 'OpenAI đang đối mặt một vụ kiện ngày càng công khai hơn.',
                    'spokenText': 'OpenAI đang bị kéo vào một cuộc đối đầu công khai hơn nhiều so với trước.',
                    'screenText': 'Cuộc đối đầu nóng lên',
                    'duration': {'estimatedDurationMs': 4200, 'actualVoiceDurationMs': None, 'pauseAfterMs': 120},
                    'tts': {'voiceStyle': 'urgent_clean', 'speed': 1.0, 'emotion': 'curious', 'energy': 'high', 'voice': 'Vietnamese_polished_Announcer_v3', 'languageBoost': 'vi', 'voiceFile': None},
                    'captionPlan': {'mode': 'phrase', 'display': 'phrase', 'maxLines': 2, 'maxWordsPerLine': 6, 'position': 'bottom_center', 'style': 'bold_white_with_shadow', 'highlightMode': 'current_phrase'},
                    'visualPlan': {'role': 'headline_hook', 'type': 'text_plus_background', 'sourceMode': 'graphic_background', 'importance': 'high'},
                    'audioPolicy': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern'], 'needHighlightSfx': True, 'allowAmbience': False},
                },
                {
                    'sceneId': 'scene_002',
                    'sceneIndex': 2,
                    'sceneType': 'news',
                    'purpose': 'setup',
                    'contentSummary': 'Doanh thu mảng data center của AMD đã chạm 5,8 tỷ đô.',
                    'spokenText': 'Cụ thể hơn, doanh thu data center của AMD đã lên tới 5,8 tỷ đô chỉ trong quý một.',
                    'screenText': '5,8 tỷ đô data center',
                    'duration': {'estimatedDurationMs': 5200, 'actualVoiceDurationMs': None, 'pauseAfterMs': 180},
                    'tts': {'voiceStyle': 'neutral_professional', 'speed': 1.0, 'emotion': 'neutral', 'energy': 'medium', 'voice': 'Vietnamese_polished_Announcer_v3', 'languageBoost': 'vi', 'voiceFile': None},
                    'captionPlan': {'mode': 'phrase', 'display': 'phrase', 'maxLines': 2, 'maxWordsPerLine': 6, 'position': 'bottom_center', 'style': 'bold_white_with_shadow', 'highlightMode': 'current_phrase'},
                    'visualPlan': {'role': 'news_context', 'type': 'headline_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
                    'audioPolicy': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['modern'], 'needHighlightSfx': False, 'allowAmbience': False},
                },
                {
                    'sceneId': 'scene_003',
                    'sceneIndex': 3,
                    'sceneType': 'important',
                    'purpose': 'payoff',
                    'contentSummary': 'Điều này cho thấy cuộc đua hạ tầng AI vẫn đang cực nóng.',
                    'spokenText': 'Điều đó cho thấy cuộc đua hạ tầng AI không hề hạ nhiệt mà còn đang nóng hơn nữa.',
                    'screenText': 'Cuộc đua chưa hạ nhiệt',
                    'duration': {'estimatedDurationMs': 4800, 'actualVoiceDurationMs': None, 'pauseAfterMs': 260},
                    'tts': {'voiceStyle': 'sharp_focus', 'speed': 1.0, 'emotion': 'firm', 'energy': 'high', 'voice': 'Vietnamese_polished_Announcer_v3', 'languageBoost': 'vi', 'voiceFile': None},
                    'captionPlan': {'mode': 'phrase', 'display': 'phrase', 'maxLines': 2, 'maxWordsPerLine': 6, 'position': 'bottom_center', 'style': 'bold_white_with_shadow', 'highlightMode': 'current_phrase'},
                    'visualPlan': {'role': 'key_takeaway', 'type': 'highlight_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
                    'audioPolicy': {'selectorSceneType': 'daily_ai_news', 'targetMoods': ['impact'], 'needHighlightSfx': True, 'allowAmbience': False},
                },
            ],
        }

    def test_build_fallback_page_plan_creates_varied_page_types(self) -> None:
        scene_plan = self.make_scene_plan()

        page_plan = build_fallback_page_plan(scene_plan)

        self.assertEqual(page_plan['version'], 1)
        self.assertEqual(len(page_plan['pages']), 3)
        self.assertEqual(page_plan['pages'][0]['pageType'], 'hook_blast')
        self.assertEqual(page_plan['pages'][1]['pageType'], 'stat_spotlight')
        self.assertEqual(page_plan['pages'][2]['pageType'], 'impact_matrix')
        self.assertEqual(page_plan['pages'][1]['sourceSceneId'], 'scene_002')
        self.assertTrue(page_plan['pages'][1]['keyStat'])

    def test_validate_page_plan_accepts_duration_hints_without_final_timing(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)

        report = validate_page_plan(page_plan, scene_plan)

        self.assertFalse(report['errors'])

    def test_compile_render_plan_preserves_timing_and_groups_pages_by_scene(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)
        tts_manifest = {
            'scenes': [
                {'sceneId': 'scene_001', 'durationMs': 4100},
                {'sceneId': 'scene_002', 'durationMs': 5300},
                {'sceneId': 'scene_003', 'durationMs': 5000},
            ]
        }

        render_plan = compile_render_plan(scene_plan, page_plan, tts_manifest, initialOffsetMs=1500, endingPadMs=1000)

        self.assertEqual(render_plan['video']['totalDurationMs'], 1500 + 4100 + 120 + 5300 + 180 + 5000 + 260 + 1000)
        self.assertEqual(render_plan['pages'][0]['startMs'], 1500)
        self.assertEqual(render_plan['pages'][0]['sourceSceneId'], 'scene_001')
        self.assertEqual(render_plan['pages'][1]['startMs'], 1500 + 4100 + 120)
        self.assertEqual(render_plan['pages'][2]['pageType'], 'impact_matrix')
        self.assertIn('beats', render_plan['pages'][0])
        self.assertIn('transition', render_plan['pages'][0])
        self.assertEqual(render_plan['version'], 2)

    def test_apply_mmx_page_updates_keeps_scene_mapping(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)
        mmx_payload = {
            'pages': [
                {
                    'pageId': 'page_002',
                    'sourceSceneId': 'scene_002',
                    'pageType': 'timeline_flow',
                    'headline': 'Mốc tăng trưởng mới',
                    'subheadline': 'Data center kéo cả quý đi lên',
                    'supportingPoints': ['5,8 tỷ đô trong quý 1'],
                    'keyStat': '5,8 tỷ đô',
                    'quoteText': '',
                    'visualEmphasis': 'timeline_signal',
                    'motionEnergy': 'medium',
                    'transitionHint': 'signal_wipe',
                }
            ]
        }

        updated = build_scene_plan.apply_mmx_page_updates(page_plan, mmx_payload)

        self.assertEqual(updated['pages'][1]['pageType'], 'timeline_flow')
        self.assertEqual(updated['pages'][1]['sourceSceneId'], 'scene_002')
        self.assertEqual(updated['pages'][1]['durationHintMs'], page_plan['pages'][1]['durationHintMs'])

    def test_build_visual_manifest_prefers_page_plan_when_available(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)
        tts_manifest = {
            'scenes': [
                {'sceneId': 'scene_001', 'durationMs': 4100},
                {'sceneId': 'scene_002', 'durationMs': 5300},
                {'sceneId': 'scene_003', 'durationMs': 5000},
            ]
        }

        manifest = build_visual_manifest.build_visual_manifest(scene_plan, tts_manifest, page_plan)

        self.assertIn('pages', manifest)
        self.assertEqual(manifest['pages'][0]['pageType'], 'hook_blast')
        self.assertEqual(manifest['pages'][1]['visual']['component'], 'StatSpotlightPage')
        self.assertEqual(manifest['pages'][2]['visual']['component'], 'ImpactMatrixPage')

    def test_build_visual_manifest_falls_back_to_scene_visuals_without_page_plan(self) -> None:
        scene_plan = self.make_scene_plan()
        tts_manifest = {
            'scenes': [
                {'sceneId': 'scene_001', 'durationMs': 4100},
                {'sceneId': 'scene_002', 'durationMs': 5300},
                {'sceneId': 'scene_003', 'durationMs': 5000},
            ]
        }

        manifest = build_visual_manifest.build_visual_manifest(scene_plan, tts_manifest, None)

        self.assertIn('scenes', manifest)
        self.assertNotIn('pages', manifest)
        self.assertEqual(manifest['scenes'][0]['visual']['component'], 'HeadlineCard')


if __name__ == '__main__':
    unittest.main()
