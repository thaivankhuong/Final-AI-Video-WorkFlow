import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / 'scripts'
BUILD_SCENE_PLAN_PATH = SCRIPTS_DIR / '02_build_scene_plan.py'

import sys
sys.path.insert(0, str(SCRIPTS_DIR))

build_spec = importlib.util.spec_from_file_location('build_scene_plan', BUILD_SCENE_PLAN_PATH)
build_scene_plan = importlib.util.module_from_spec(build_spec)
assert build_spec and build_spec.loader
build_spec.loader.exec_module(build_scene_plan)

from scene_planner.validate_scene_plan import validate_scene_plan
from scene_planner.narration_rewrite import rewrite_scene_plan_v2


def make_scene(scene_id: str, scene_index: int, beat_type: str, scene_type: str, spoken_text: str, screen_text: str) -> dict:
    return {
        'sceneId': scene_id,
        'sceneIndex': scene_index,
        'beatType': beat_type,
        'sceneType': scene_type,
        'purpose': 'test purpose',
        'contentSummary': spoken_text,
        'spokenText': spoken_text,
        'screenText': screen_text,
        'altHeadlineOptions': [screen_text],
        'emotionTarget': 'curious',
        'retentionGoal': 'keep watching',
        'duration': {
            'estimatedDurationMs': 4200,
            'actualVoiceDurationMs': None,
            'pauseAfterMs': 300,
        },
        'tts': {
            'voiceStyle': 'neutral_professional',
            'speed': 1.0,
            'emotion': 'neutral_professional',
            'energy': 'medium',
            'voice': 'Vietnamese_kindhearted_girl',
            'languageBoost': 'vi',
            'voiceFile': None,
        },
        'captionPlan': {
            'mode': 'phrase',
            'maxWordsPerLine': 6,
            'maxLines': 2,
        },
        'visualPlan': {
            'type': 'headline_card',
            'sourceMode': 'graphic_background',
            'importance': 'medium',
            'role': 'news_context',
        },
        'audioPolicy': {
            'selectorSceneType': 'daily_ai_news',
            'targetMoods': ['modern', 'clean'],
            'needHighlightSfx': scene_type in {'hook', 'important'},
            'allowAmbience': False,
        },
        'retentionRole': 'detail',
        'visualBeatEveryMs': 2400,
        'patternInterrupt': 'headline_swap',
        'energyCurve': 'steady',
        'headlineStrength': 0.8,
        'CTAOpportunity': False,
        'factSource': {
            'claimIds': [f'claim_{scene_index:03d}'],
            'articleUrl': 'https://example.com/story',
        },
    }


class NarrationRewriteTests(unittest.TestCase):
    def make_plan(self) -> dict:
        return {
            'version': 2,
            'videoInputRef': 'video_input.json',
            'storyArc': {
                'headline': 'Musk v Altman live audio stream',
                'sceneCount': 4,
                'arcBeats': ['hook', 'setup', 'evidence', 'ending'],
            },
            'coreConflict': {
                'setup': 'OpenAI is being pulled into a more public legal fight.',
                'contradiction': 'The company says it serves the public, but the fight keeps becoming more theatrical.',
                'payoff': 'That tension changes how people judge OpenAI.',
            },
            'scenes': [
                make_scene('scene_001', 1, 'hook', 'hook', 'Nếu bạn đang theo dõi cuộc chiến pháp lý giữa Elon Musk và Sam Altman, thì?', 'Musk v Altman?'),
                make_scene('scene_002', 2, 'setup', 'news', 'Bối cảnh của câu chuyện nằm ở đây: tuần tới sẽ có một buổi livestream công khai về vụ kiện này.', 'Livestream tuần tới'),
                make_scene('scene_003', 3, 'evidence', 'explain', 'Chi tiết cụ thể được đưa ra là lịch phát trực tiếp đã được ấn định cho tuần sau.', 'Lịch phát trực tiếp'),
                make_scene('scene_004', 4, 'ending', 'ending', 'Điểm chốt cuối cùng là cuộc tranh chấp này sẽ tiếp tục tác động tới cách người ta nhìn OpenAI.', 'OpenAI bị soi tiếp'),
            ],
        }

    def test_rewrite_scene_plan_v2_reduces_narrative_errors_and_boilerplate(self) -> None:
        original = self.make_plan()
        baseline_validation = validate_scene_plan({'version': 1, 'videoInputRef': 'video_input.json', 'storyArc': original['storyArc'], 'coreConflict': original['coreConflict'], 'scenes': original['scenes']})
        baseline_errors = baseline_validation['narrativeValidation']['summary']['errorCount']
        baseline_warnings = baseline_validation['narrativeValidation']['summary']['warningCount']

        rewritten, report = rewrite_scene_plan_v2(original)

        rewritten_validation = validate_scene_plan({'version': 1, 'videoInputRef': 'video_input.json', 'storyArc': rewritten['storyArc'], 'coreConflict': rewritten['coreConflict'], 'scenes': rewritten['scenes']})
        summary = rewritten_validation['narrativeValidation']['summary']

        self.assertLess(summary['errorCount'], baseline_errors)
        self.assertLess(summary['warningCount'], baseline_warnings)
        self.assertEqual(summary['errorCount'], 0)
        self.assertNotIn('Bối cảnh của câu chuyện nằm ở đây', rewritten['scenes'][1]['spokenText'])
        self.assertNotIn('Chi tiết cụ thể được đưa ra là', rewritten['scenes'][2]['spokenText'])
        self.assertNotIn('Điểm chốt cuối cùng là', rewritten['scenes'][3]['spokenText'])
        self.assertFalse(rewritten['scenes'][0]['spokenText'].strip().endswith('thì?'))
        self.assertTrue(report['changedScenes'])

    def test_rewrite_scene_plan_v2_preserves_non_spoken_scene_contract(self) -> None:
        original = self.make_plan()

        rewritten, report = rewrite_scene_plan_v2(original)

        self.assertEqual(len(rewritten['scenes']), len(original['scenes']))
        for before, after in zip(original['scenes'], rewritten['scenes']):
            self.assertEqual(after['sceneId'], before['sceneId'])
            self.assertEqual(after['sceneIndex'], before['sceneIndex'])
            self.assertEqual(after['beatType'], before['beatType'])
            self.assertEqual(after['screenText'], before['screenText'])
            self.assertEqual(after['duration'], before['duration'])
            self.assertEqual(after['factSource'], before['factSource'])
        self.assertIn('before', report)
        self.assertIn('after', report)
        self.assertIn('changedScenes', report)

    def test_rewrite_scene_plan_v2_cleans_truncated_fragments_and_duplicate_connectors(self) -> None:
        plan = {
            'version': 2,
            'videoInputRef': 'video_input.json',
            'storyArc': {
                'headline': 'Is AI ruining fashion?',
                'sceneCount': 3,
                'arcBeats': ['setup', 'evidence', 'contradiction'],
            },
            'coreConflict': 'Brand identity is getting flattened.',
            'scenes': [
                make_scene('scene_001', 1, 'setup', 'news', 'Cụ thể, Có những lý do thuyết phục để tin rằng thứ mà giới công nghệ gọi là "slop" – tạm dịch.', 'AI vào thời trang'),
                make_scene('scene_002', 2, 'evidence', 'explain', 'Đáng chú ý là Rất ít thương hiệu giữ được bản sắc riêng biệt, và người tiêu dùng ngày càng khó phân biệt đâu, đồng thời và đây.', 'Bản sắc bị bào mòn'),
                make_scene('scene_003', 3, 'contradiction', 'important', 'Nhưng mâu thuẫn nằm ở chỗ Nhưng khi máy móc quyết định điều gì là "đúng" để mặc, thì ranh giới giữa các thương hiệu, thậm.', 'Máy móc quyết định'),
            ],
        }
        plan['scenes'][0]['contentSummary'] = 'Có những lý do thuyết phục để tin rằng thứ mà giới công nghệ gọi là slop không còn bị giới hạn trên không gian mạng nữa. Nó đã len lỏi vào ngành thời trang.'
        plan['scenes'][1]['contentSummary'] = 'Rất ít thương hiệu giữ được bản sắc riêng biệt, và người tiêu dùng ngày càng khó phân biệt đâu là phong cách, đâu chỉ là sản phẩm của thuật toán.'
        plan['scenes'][2]['contentSummary'] = 'Nhưng khi máy móc quyết định điều gì là đúng để mặc, thì ranh giới giữa các thương hiệu và giữa các cá nhân đang dần bị xóa nhòa.'

        rewritten, _ = rewrite_scene_plan_v2(plan)
        rewritten_text = ' '.join(scene['spokenText'] for scene in rewritten['scenes'])

        self.assertNotIn('thứ mà giới công nghệ gọi là "slop" – tạm dịch.', rewritten_text)
        self.assertNotIn('đồng thời và đây.', rewritten_text)
        self.assertNotIn('Nhưng mâu thuẫn nằm ở chỗ Nhưng', rewritten_text)
        self.assertNotIn('các thương hiệu, thậm.', rewritten_text)
        self.assertIn('len lỏi vào ngành thời trang', rewritten_text)
        self.assertIn('giữa các thương hiệu và giữa các cá nhân', rewritten_text)

    def test_rewrite_scene_plan_v2_preserves_structured_core_conflict_and_adds_bridges(self) -> None:
        plan = self.make_plan()
        plan['scenes'][1]['spokenText'] = 'Chi tiết cụ thể được đưa ra là buổi livestream này sẽ diễn ra công khai vào tuần tới.'
        plan['scenes'][2]['spokenText'] = 'Lịch phát trực tiếp đã được ấn định cho tuần sau.'

        rewritten, report = rewrite_scene_plan_v2(plan)

        self.assertIsInstance(rewritten['coreConflict'], dict)
        self.assertEqual(rewritten['coreConflict']['setup'], plan['coreConflict']['setup'])
        self.assertIn('changedScenes', report)
        self.assertTrue(any(scene_id in {'scene_002', 'scene_003'} for scene_id in report['changedScenes']))
        self.assertTrue(
            rewritten['scenes'][2]['spokenText'].lower().startswith(('đáng chú ý hơn là', 'vì thế', 'nhưng', 'quan trọng hơn', 'lịch phát trực tiếp'))
            or 'livestream' in rewritten['scenes'][2]['spokenText'].lower()
        )

    def test_build_generic_editorial_bundle_emits_rewrite_report_artifact(self) -> None:
        video_input = {
            'article': {
                'title': 'Musk v. Altman is getting a live audio stream next week.',
                'url': 'https://example.com/story',
                'summary': 'A public livestream is scheduled next week around the legal fight.',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'Musk và Altman sẽ có livestream tuần tới.', 'estimatedDurationSec': 4.2},
                    {'index': 2, 'text': 'Vụ kiện đang kéo dài và tiếp tục thu hút chú ý.', 'estimatedDurationSec': 4.5},
                    {'index': 3, 'text': 'Buổi phát công khai khiến câu chuyện nóng hơn.', 'estimatedDurationSec': 4.0},
                    {'index': 4, 'text': 'Điều đó có thể ảnh hưởng cách công chúng nhìn OpenAI.', 'estimatedDurationSec': 4.7},
                ]
            }
        }

        with tempfile.TemporaryDirectory() as tmpdir:
            pipeline_dir = Path(tmpdir)
            bundle = build_scene_plan.build_generic_editorial_bundle(pipeline_dir, video_input)

            self.assertIn('narration_rewrite', bundle)
            self.assertTrue((pipeline_dir / 'narration_review.json').exists())
            self.assertTrue((pipeline_dir / 'narration_rewrite.json').exists())
            rewrite_artifact = json.loads((pipeline_dir / 'narration_rewrite.json').read_text(encoding='utf-8'))
            self.assertIn('changedScenes', rewrite_artifact)

    def test_apply_mmx_narration_updates_replaces_only_narration_fields(self) -> None:
        plan = self.make_plan()
        mmx_payload = {
            'scenes': [
                {
                    'sceneId': 'scene_002',
                    'contentSummary': 'Buổi livestream công khai sẽ là cột mốc mới trong vụ kiện này.',
                    'spokenText': 'Tuần tới, vụ kiện này sẽ bước ra công khai bằng một buổi livestream mà ai cũng có thể theo dõi.',
                    'screenText': 'Livestream công khai',
                    'altHeadlineOptions': ['Livestream công khai', 'Vụ kiện ra ánh sáng'],
                }
            ]
        }

        updated = build_scene_plan.apply_mmx_narration_updates(plan, mmx_payload)

        self.assertEqual(updated['scenes'][1]['spokenText'], 'Tuần tới, vụ kiện này sẽ bước ra công khai bằng một buổi livestream mà ai cũng có thể theo dõi.')
        self.assertEqual(updated['scenes'][1]['contentSummary'], 'Buổi livestream công khai sẽ là cột mốc mới trong vụ kiện này.')
        self.assertEqual(updated['scenes'][1]['screenText'], 'Livestream công khai')
        self.assertEqual(updated['scenes'][1]['altHeadlineOptions'], ['Livestream công khai', 'Vụ kiện ra ánh sáng'])
        self.assertEqual(updated['scenes'][1]['duration'], plan['scenes'][1]['duration'])
        self.assertEqual(updated['scenes'][1]['factSource'], plan['scenes'][1]['factSource'])

    def test_build_generic_editorial_bundle_prefers_mmx_narration_when_available(self) -> None:
        video_input = {
            'article': {
                'title': 'AMD revenue jumps sharply on data center demand.',
                'url': 'https://example.com/amd',
                'summary': 'AMD says data center sales hit 5.8 billion dollars in Q1.',
                'source': 'theverge',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'AMD vừa báo doanh thu tăng mạnh.', 'estimatedDurationSec': 4.2},
                    {'index': 2, 'text': 'Mảng data center đang kéo tăng trưởng lên rõ rệt.', 'estimatedDurationSec': 4.5},
                    {'index': 3, 'text': 'Điều đó cho thấy cuộc đua hạ tầng AI vẫn rất nóng.', 'estimatedDurationSec': 4.0},
                    {'index': 4, 'text': 'Đây không chỉ là chuyện của AMD mà còn là tín hiệu của cả thị trường.', 'estimatedDurationSec': 4.7},
                ]
            }
        }

        def fake_runner(prompt: str, model: str) -> dict:
            self.assertIn('natural spoken Vietnamese', prompt)
            return {
                'scenes': [
                    {
                        'sceneId': 'scene_001',
                        'contentSummary': 'AMD tăng doanh thu mạnh nhờ mảng data center.',
                        'spokenText': 'AMD vừa báo doanh thu tăng vọt, và phần đáng chú ý nhất nằm ở mảng data center.',
                        'screenText': 'AMD tăng vọt',
                        'altHeadlineOptions': ['AMD tăng vọt', 'Data center bùng nổ'],
                    },
                    {
                        'sceneId': 'scene_002',
                        'contentSummary': 'Data center đạt 5,8 tỷ đô trong quý 1.',
                        'spokenText': 'Cụ thể hơn, doanh thu data center của hãng đã chạm 5,8 tỷ đô chỉ trong quý 1.',
                    },
                ]
            }

        with tempfile.TemporaryDirectory() as tmpdir:
            pipeline_dir = Path(tmpdir)
            bundle = build_scene_plan.build_generic_editorial_bundle(
                pipeline_dir,
                video_input,
                mmx_model='MiniMax-M2.7',
                mmx_runner=fake_runner,
            )

            self.assertEqual(bundle['scene_plan_v2']['scenes'][0]['spokenText'], 'AMD vừa báo doanh thu tăng vọt, và phần đáng chú ý nhất nằm ở mảng data center.')
            self.assertEqual(bundle['scene_plan_v2']['scenes'][1]['contentSummary'], 'Data center đạt 5,8 tỷ đô trong quý 1.')
            self.assertEqual(bundle['scene_plan']['scenes'][0]['screenText'], 'AMD tăng vọt')
            self.assertTrue((pipeline_dir / 'scene_plan_v2_mmx.json').exists())


if __name__ == '__main__':
    unittest.main()
