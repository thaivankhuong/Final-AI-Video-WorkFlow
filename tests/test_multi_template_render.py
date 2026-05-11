import importlib.util
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / 'scripts'
MASTER_TIMELINE_PATH = SCRIPTS_DIR / '07_build_master_timeline.py'
RENDER_VIDEO_PATH = SCRIPTS_DIR / '09_render_video.py'

import sys
sys.path.insert(0, str(SCRIPTS_DIR))

master_spec = importlib.util.spec_from_file_location('build_master_timeline', MASTER_TIMELINE_PATH)
build_master_timeline = importlib.util.module_from_spec(master_spec)
assert master_spec and master_spec.loader
master_spec.loader.exec_module(build_master_timeline)

render_spec = importlib.util.spec_from_file_location('render_video', RENDER_VIDEO_PATH)
render_video = importlib.util.module_from_spec(render_spec)
assert render_spec and render_spec.loader
render_spec.loader.exec_module(render_video)


class MultiTemplateRenderTests(unittest.TestCase):
    def test_pick_template_id_prefers_explicit_choice(self) -> None:
        timeline = {'templateId': 'DailyAiNewsDynamicV1'}

        template_id = render_video.pick_template_id(timeline)

        self.assertEqual(template_id, 'DailyAiNewsDynamicV1')

    def test_pick_template_id_falls_back_to_default(self) -> None:
        timeline = {}

        template_id = render_video.pick_template_id(timeline)

        self.assertEqual(template_id, 'DailyAiNewsV2')

    def test_build_remotion_props_preserves_template_and_render_plan(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            project_root = Path(tmp_dir)
            runtime_dir = project_root / 'runtime'
            runtime_dir.mkdir()
            voice_file = project_root / 'voice.mp3'
            voice_file.write_bytes(b'voice')
            bgm_file = project_root / 'bg.mp3'
            bgm_file.write_bytes(b'bg')
            caption_file = project_root / 'caption.json'
            caption_file.write_text('{"phrases": [], "mode": "phrase_v1"}', encoding='utf-8')

            timeline = {
                'videoId': 'daily-ai-news-test',
                'title': 'Test title',
                'language': 'vi-VN',
                'format': '9:16',
                'totalDurationMs': 9000,
                'templateId': 'DailyAiNewsDynamicV1',
                'renderPlan': {'version': 1, 'video': {'totalDurationMs': 9000}, 'scenes': [], 'pages': []},
                'article': {'title': 'Test title'},
                'audio': {
                    'backgroundMusic': {
                        'file': 'bg.mp3',
                        'duck_under_voice_db': -28,
                        'recommended_volume_db': -24,
                    }
                },
                'scenes': [
                    {
                        'sceneId': 'scene_001',
                        'sceneType': 'hook',
                        'startMs': 1500,
                        'screenText': 'Headline',
                        'spokenText': 'Body',
                        'pauseAfterMs': 180,
                        'voice': {'file': 'voice.mp3', 'durationMs': 4200},
                        'captions': {'captionFile': 'caption.json', 'mode': 'phrase_v1'},
                        'audio': {'highlightSfx': []},
                        'visual': {'component': 'HookBlastPage'},
                        'pageVisuals': [{'pageId': 'page_001', 'sourceSceneId': 'scene_001', 'pageType': 'hook_blast', 'durationMs': 4200, 'visual': {'component': 'HookBlastPage'}}],
                    }
                ],
                'output': {'videoPath': 'out.mp4', 'metadataPath': 'meta.json'},
            }

            props = render_video.build_remotion_props(
                timeline=timeline,
                project_root=project_root,
                runtime_audio_dir=runtime_dir,
                date_key='2026-05-06',
                run_stem='run001',
            )

            self.assertEqual(props['templateId'], 'DailyAiNewsDynamicV1')
            self.assertEqual(props['renderPlan']['video']['totalDurationMs'], 9000)
            self.assertEqual(props['audio']['segments'][0]['pageVisuals'][0]['pageType'], 'hook_blast')
            self.assertIn('/runtime/2026-05-06/run001/', props['audio']['backgroundMusic']['webSrc'])


if __name__ == '__main__':
    unittest.main()
