import unittest
from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / 'scripts'
sys.path.insert(0, str(SCRIPTS_DIR))

from scene_planner.page_plan import build_fallback_page_plan
from scene_planner.page_plan_validate import validate_or_fallback_page_plan, validate_page_plan_contract


class PagePlanContractTests(unittest.TestCase):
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
                    'contentSummary': 'OpenAI đang bị kéo vào một cuộc đối đầu công khai hơn nhiều so với trước.',
                    'spokenText': 'OpenAI đang bị kéo vào một cuộc đối đầu công khai hơn nhiều so với trước.',
                    'screenText': 'Cuộc đối đầu nóng lên',
                    'altHeadlineOptions': ['Đối đầu công khai', 'Mọi thứ đang nóng hơn'],
                    'duration': {'estimatedDurationMs': 4200, 'actualVoiceDurationMs': None, 'pauseAfterMs': 120},
                    'visualPlan': {'role': 'headline_hook', 'type': 'text_plus_background', 'sourceMode': 'graphic_background', 'importance': 'high'},
                    'factSource': {'claimIds': ['claim_001'], 'articleUrl': 'https://example.com/story'},
                },
                {
                    'sceneId': 'scene_002',
                    'sceneIndex': 2,
                    'sceneType': 'news',
                    'purpose': 'setup',
                    'contentSummary': 'Doanh thu mảng data center của AMD đã chạm 5,8 tỷ đô chỉ trong quý một.',
                    'spokenText': 'Doanh thu data center của AMD đã lên tới 5,8 tỷ đô chỉ trong quý một.',
                    'screenText': '5,8 tỷ đô data center',
                    'altHeadlineOptions': ['AMD tăng tốc mạnh', 'Data center kéo cả quý'],
                    'duration': {'estimatedDurationMs': 5200, 'actualVoiceDurationMs': None, 'pauseAfterMs': 180},
                    'visualPlan': {'role': 'news_context', 'type': 'headline_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
                    'factSource': {'claimIds': ['claim_002'], 'articleUrl': 'https://example.com/story'},
                },
                {
                    'sceneId': 'scene_003',
                    'sceneIndex': 3,
                    'sceneType': 'news',
                    'purpose': 'evidence',
                    'contentSummary': 'CEO cho biết “đây là thời điểm quyết định” cho toàn bộ thị trường AI.',
                    'spokenText': 'CEO cho biết “đây là thời điểm quyết định” cho toàn bộ thị trường AI.',
                    'screenText': 'Thời điểm quyết định',
                    'altHeadlineOptions': ['Trích dẫn đáng chú ý'],
                    'duration': {'estimatedDurationMs': 4800, 'actualVoiceDurationMs': None, 'pauseAfterMs': 200},
                    'visualPlan': {'role': 'quote_signal', 'type': 'headline_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
                    'factSource': {'claimIds': ['claim_003'], 'articleUrl': 'https://example.com/story'},
                },
                {
                    'sceneId': 'scene_004',
                    'sceneIndex': 4,
                    'sceneType': 'ending',
                    'purpose': 'payoff',
                    'contentSummary': 'Điều này cho thấy cuộc đua hạ tầng AI vẫn đang cực nóng.',
                    'spokenText': 'Điều đó cho thấy cuộc đua hạ tầng AI không hề hạ nhiệt mà còn đang nóng hơn nữa.',
                    'screenText': 'Cuộc đua chưa hạ nhiệt',
                    'altHeadlineOptions': ['Áp lực vẫn còn', 'Chưa có dấu hiệu chậm lại'],
                    'duration': {'estimatedDurationMs': 4600, 'actualVoiceDurationMs': None, 'pauseAfterMs': 260},
                    'visualPlan': {'role': 'key_takeaway', 'type': 'highlight_card', 'sourceMode': 'graphic_background', 'importance': 'high'},
                    'factSource': {'claimIds': ['claim_004'], 'articleUrl': 'https://example.com/story'},
                },
            ],
        }

    def test_build_fallback_page_plan_matches_new_contract(self) -> None:
        page_plan = build_fallback_page_plan(self.make_scene_plan())

        self.assertEqual(page_plan['version'], 1)
        self.assertEqual(len(page_plan['pages']), 4)
        self.assertEqual(page_plan['pages'][0]['pageType'], 'hook_blast')
        self.assertEqual(page_plan['pages'][1]['pageType'], 'stat_spotlight')
        self.assertEqual(page_plan['pages'][2]['pageType'], 'quote_focus')
        self.assertEqual(page_plan['pages'][3]['pageType'], 'takeaway_punch')
        self.assertIn('durationHintMs', page_plan['pages'][0])
        self.assertIn('timingWeight', page_plan['pages'][0])
        self.assertIn('mediaStrategy', page_plan['pages'][0])
        self.assertIn('factSourceRefs', page_plan['pages'][0])
        self.assertNotIn('startMs', page_plan['pages'][0])
        self.assertNotIn('durationMs', page_plan['pages'][0])

    def test_validate_rejects_unknown_page_type(self) -> None:
        page_plan = build_fallback_page_plan(self.make_scene_plan())
        page_plan['pages'][0]['pageType'] = 'unknown_layout'

        report = validate_page_plan_contract(page_plan, self.make_scene_plan())

        self.assertFalse(report['valid'])
        self.assertTrue(any('unsupported pageType' in error for error in report['errors']))

    def test_validate_normalizes_legacy_page_type_aliases(self) -> None:
        page_plan = build_fallback_page_plan(self.make_scene_plan())
        page_plan['pages'][0]['pageType'] = 'impact_card'
        page_plan['pages'][3]['pageType'] = 'summary_punch'

        report = validate_page_plan_contract(page_plan, self.make_scene_plan())
        normalized_pages = report['normalizedPagePlan']['pages']

        self.assertTrue(report['valid'])
        self.assertEqual(normalized_pages[0]['pageType'], 'impact_matrix')
        self.assertEqual(normalized_pages[3]['pageType'], 'takeaway_punch')

    def test_validate_requires_stat_fact_source_ref(self) -> None:
        page_plan = build_fallback_page_plan(self.make_scene_plan())
        page_plan['pages'][1]['factSourceRefs'] = [
            ref for ref in page_plan['pages'][1]['factSourceRefs'] if ref['type'] != 'stat'
        ]

        report = validate_page_plan_contract(page_plan, self.make_scene_plan())

        self.assertFalse(report['valid'])
        self.assertTrue(any('type=stat' in error for error in report['errors']))

    def test_validate_requires_quote_fact_source_ref(self) -> None:
        page_plan = build_fallback_page_plan(self.make_scene_plan())
        page_plan['pages'][2]['factSourceRefs'] = [
            ref for ref in page_plan['pages'][2]['factSourceRefs'] if ref['type'] != 'quote'
        ]

        report = validate_page_plan_contract(page_plan, self.make_scene_plan())

        self.assertFalse(report['valid'])
        self.assertTrue(any('type=quote' in error for error in report['errors']))

    def test_validate_normalizes_text_overflow_before_validation(self) -> None:
        page_plan = build_fallback_page_plan(self.make_scene_plan())
        page_plan['pages'][0]['headline'] = 'H' * 80
        page_plan['pages'][0]['subheadline'] = 'S' * 140
        page_plan['pages'][0]['supportingPoints'] = ['B' * 90]
        page_plan['pages'][0]['visualEmphasis'] = ['V' * 60]

        report = validate_page_plan_contract(page_plan, self.make_scene_plan())
        normalized = report['normalizedPagePlan']['pages'][0]

        self.assertTrue(report['valid'])
        self.assertLessEqual(len(normalized['headline']), 52)
        self.assertLessEqual(len(normalized['subheadline']), 110)
        self.assertLessEqual(len(normalized['supportingPoints'][0]), 60)
        self.assertLessEqual(len(normalized['visualEmphasis'][0]), 32)
        self.assertTrue(any('normalized before validation' in warning for warning in report['warnings']))

    def test_invalid_mmx_output_triggers_deterministic_fallback(self) -> None:
        scene_plan = self.make_scene_plan()
        invalid_page_plan = {
            'version': 1,
            'planner': {'type': 'mmx'},
            'pages': [
                {
                    'pageId': 'page_001',
                    'sourceSceneId': 'scene_001',
                    'pageType': 'unknown_layout',
                    'durationHintMs': 4000,
                    'timingWeight': 1.0,
                    'headline': 'Bad page',
                    'subheadline': 'Bad page',
                    'supportingPoints': ['Bad'],
                    'keyStat': '',
                    'quoteText': '',
                    'visualEmphasis': ['bad'],
                    'motionEnergy': 'medium',
                    'transitionHint': 'signal_wipe',
                    'mediaStrategy': 'data_card',
                    'factSourceRefs': [],
                }
            ],
        }

        normalized, report = validate_or_fallback_page_plan(invalid_page_plan, scene_plan)

        self.assertTrue(report['valid'])
        self.assertEqual(len(normalized['pages']), 4)
        self.assertEqual(normalized['pages'][0]['pageType'], 'hook_blast')
        self.assertTrue(any('deterministic fallback' in warning for warning in report['warnings']))


if __name__ == '__main__':
    unittest.main()
