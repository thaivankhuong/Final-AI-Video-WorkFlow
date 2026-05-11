import unittest
from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / 'scripts'
sys.path.insert(0, str(SCRIPTS_DIR))

from scene_planner.page_plan import build_fallback_page_plan
from scene_planner.render_plan import compile_render_plan


class RenderPlanCompilerTests(unittest.TestCase):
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
                    'altHeadlineOptions': ['Đối đầu công khai'],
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
                    'altHeadlineOptions': ['AMD tăng tốc mạnh'],
                    'duration': {'estimatedDurationMs': 5200, 'actualVoiceDurationMs': None, 'pauseAfterMs': 180},
                    'visualPlan': {'role': 'news_context', 'type': 'headline_card', 'sourceMode': 'graphic_background', 'importance': 'medium'},
                    'factSource': {'claimIds': ['claim_002'], 'articleUrl': 'https://example.com/story'},
                },
            ],
        }

    def make_tts_manifest(self) -> dict:
        return {
            'scenes': [
                {'sceneId': 'scene_001', 'durationMs': 4100, 'voiceFile': 'voice1.mp3', 'subtitleFile': 'voice1.srt'},
                {'sceneId': 'scene_002', 'durationMs': 5300, 'voiceFile': 'voice2.mp3', 'subtitleFile': 'voice2.srt'},
            ]
        }

    def make_caption_timeline(self) -> dict:
        return {
            'version': 1,
            'mode': 'phrase_v1',
            'scenes': [
                {'sceneId': 'scene_001', 'captionFile': 'captions/scene_001_caption.json', 'subtitleFile': 'voice1.srt', 'mode': 'phrase_v1', 'phraseCount': 2},
                {'sceneId': 'scene_002', 'captionFile': 'captions/scene_002_caption.json', 'subtitleFile': 'voice2.srt', 'mode': 'phrase_v1', 'phraseCount': 3},
            ],
        }

    def make_selected_audio_plan(self) -> dict:
        return {
            'version': 1,
            'videoAudio': {'backgroundMusic': {'file': 'bg.mp3'}},
            'sceneSelections': [
                {
                    'sceneId': 'scene_001',
                    'selection': {'highlightSfx': [], 'ambience': []},
                    'resolvedPlacements': {
                        'highlightSfx': [
                            {'assetId': 'sfx_001', 'file': 'sfx/hit.mp3', 'atSceneOffsetMs': 250, 'volumeDb': -14, 'reason': 'scene emphasis'}
                        ],
                        'ambience': [],
                    },
                },
                {
                    'sceneId': 'scene_002',
                    'selection': {'highlightSfx': [], 'ambience': []},
                    'resolvedPlacements': {
                        'highlightSfx': [],
                        'ambience': [
                            {'assetId': 'amb_001', 'file': 'ambience/bed.mp3', 'volumeDb': -28}
                        ],
                    },
                },
            ],
        }

    def test_compile_render_plan_emits_resolved_timing_beats_and_cues(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)
        render_plan = compile_render_plan(
            scene_plan,
            page_plan,
            self.make_tts_manifest(),
            self.make_caption_timeline(),
            self.make_selected_audio_plan(),
            initialOffsetMs=1500,
            endingPadMs=1000,
        )

        self.assertEqual(render_plan['version'], 2)
        self.assertEqual(render_plan['video']['totalDurationMs'], 1500 + 4100 + 120 + 5300 + 180 + 1000)
        self.assertEqual(render_plan['pages'][0]['startMs'], 1500)
        self.assertEqual(render_plan['pages'][0]['durationMs'], 4100)
        self.assertIn('beats', render_plan['pages'][0])
        self.assertIn('transition', render_plan['pages'][0])
        self.assertIn('captionGroups', render_plan['pages'][0])
        self.assertIn('audioCues', render_plan['pages'][0])
        self.assertEqual(render_plan['pages'][0]['captionGroups'][0]['captionFile'], 'captions/scene_001_caption.json')
        self.assertEqual(render_plan['pages'][0]['audioCues'][0]['type'], 'semantic_sfx')
        self.assertEqual(render_plan['pages'][1]['audioCues'][0]['type'], 'ambience')

    def test_compile_render_plan_keeps_page_timing_inside_scene_voice_duration(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)
        page_plan['pages'][1]['durationHintMs'] = 999999
        page_plan['pages'][1]['timingWeight'] = 9.0

        render_plan = compile_render_plan(
            scene_plan,
            page_plan,
            self.make_tts_manifest(),
            self.make_caption_timeline(),
            self.make_selected_audio_plan(),
        )

        scene_2 = next(scene for scene in render_plan['scenes'] if scene['sceneId'] == 'scene_002')
        total_page_duration = sum(page['durationMs'] for page in scene_2['pages'])
        self.assertEqual(total_page_duration, scene_2['voiceDurationMs'])

    def test_compile_render_plan_supports_multiple_pages_per_scene(self) -> None:
        scene_plan = self.make_scene_plan()
        page_plan = build_fallback_page_plan(scene_plan)
        duplicate = dict(page_plan['pages'][1])
        duplicate['pageId'] = 'page_002b'
        duplicate['headline'] = 'Tác động tiếp theo'
        duplicate['timingWeight'] = 2.0
        page_plan['pages'].append(duplicate)

        render_plan = compile_render_plan(
            scene_plan,
            page_plan,
            self.make_tts_manifest(),
            self.make_caption_timeline(),
            self.make_selected_audio_plan(),
        )

        scene_2 = next(scene for scene in render_plan['scenes'] if scene['sceneId'] == 'scene_002')
        self.assertEqual(scene_2['pageCount'], 2)
        self.assertEqual(sum(page['durationMs'] for page in scene_2['pages']), scene_2['voiceDurationMs'])
        self.assertLess(scene_2['pages'][0]['startMs'], scene_2['pages'][1]['startMs'])


if __name__ == '__main__':
    unittest.main()
