import importlib.util
import unittest
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPT_PATH = REPO_ROOT / 'scripts' / 'audio_asset_selector.py'
SPEC = importlib.util.spec_from_file_location('audio_asset_selector', SCRIPT_PATH)
selector = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(selector)


class AudioAssetSelectorTests(unittest.TestCase):
    def test_selector_prefers_news_bgm_and_highlight_sfx_for_daily_ai_news(self) -> None:
        manifest = {
            'assets': [
                {
                    'id': 'bgm_news_modern_clean_120s_001',
                    'group': 'bgm',
                    'category': 'news',
                    'file': 'assets/audio/bgm/news/bgm_news_modern_clean_120s_001.mp3',
                    'mood': ['clean', 'modern'],
                    'tags': ['tech', 'news'],
                    'loopable': True,
                    'energy': 'medium',
                    'status': 'approved'
                },
                {
                    'id': 'bgm_buddhist_peaceful_soft_180s_001',
                    'group': 'bgm',
                    'category': 'buddhist',
                    'file': 'assets/audio/bgm/buddhist/bgm_buddhist_peaceful_soft_180s_001.mp3',
                    'mood': ['peaceful'],
                    'tags': ['meditation'],
                    'loopable': True,
                    'energy': 'low',
                    'status': 'approved'
                },
                {
                    'id': 'sfx_highlight_soft_hit_bright_1s_001',
                    'group': 'sfx',
                    'category': 'highlight',
                    'file': 'assets/audio/sfx/highlight/sfx_highlight_soft_hit_bright_1s_001.wav',
                    'mood': ['bright'],
                    'tags': ['headline'],
                    'status': 'approved'
                },
                {
                    'id': 'amb_rain_light_window_calm_10s_001',
                    'group': 'ambience',
                    'category': 'rain',
                    'file': 'assets/audio/ambience/rain/amb_rain_light_window_calm_10s_001.wav',
                    'mood': ['calm'],
                    'status': 'approved'
                }
            ]
        }
        rules = {
            'default_policy': {
                'selector_status_allowlist': ['approved']
            },
            'scene_type_rules': {
                'daily_ai_news': {
                    'preferred_bgm': ['news', 'calm'],
                    'preferred_sfx': ['highlight', 'notification'],
                    'preferred_ambience': [],
                    'avoid': ['buddhist']
                }
            }
        }

        result = selector.select_assets(
            manifest=manifest,
            rules=rules,
            scene_type='daily_ai_news',
            moods=['modern'],
            need_highlight=True,
            allow_ambience=False,
        )

        self.assertEqual(result['backgroundMusic']['id'], 'bgm_news_modern_clean_120s_001')
        self.assertEqual(result['highlightSfx'][0]['id'], 'sfx_highlight_soft_hit_bright_1s_001')
        self.assertEqual(result['ambience'], [])

    def test_selector_prefers_temple_ambience_for_buddhist_story(self) -> None:
        manifest = {
            'assets': [
                {
                    'id': 'bgm_buddhist_peaceful_soft_180s_001',
                    'group': 'bgm',
                    'category': 'buddhist',
                    'file': 'assets/audio/bgm/buddhist/bgm_buddhist_peaceful_soft_180s_001.mp3',
                    'mood': ['peaceful', 'reflective'],
                    'loopable': True,
                    'energy': 'low',
                    'status': 'approved'
                },
                {
                    'id': 'amb_temple_birds_morning_peaceful_15s_001',
                    'group': 'ambience',
                    'category': 'temple',
                    'file': 'assets/audio/ambience/temple/amb_temple_birds_morning_peaceful_15s_001.wav',
                    'mood': ['peaceful'],
                    'status': 'approved'
                },
                {
                    'id': 'sfx_notification_soft_clean_1s_001',
                    'group': 'sfx',
                    'category': 'notification',
                    'file': 'assets/audio/sfx/notification/sfx_notification_soft_clean_1s_001.wav',
                    'mood': ['clean'],
                    'status': 'approved'
                }
            ]
        }
        rules = {
            'default_policy': {
                'selector_status_allowlist': ['approved']
            },
            'scene_type_rules': {
                'buddhist_story': {
                    'preferred_bgm': ['buddhist', 'calm'],
                    'preferred_sfx': ['transition', 'hit'],
                    'preferred_ambience': ['temple', 'rain'],
                    'avoid': ['notification', 'news']
                }
            }
        }

        result = selector.select_assets(
            manifest=manifest,
            rules=rules,
            scene_type='buddhist_story',
            moods=['peaceful'],
            need_highlight=False,
            allow_ambience=True,
        )

        self.assertEqual(result['backgroundMusic']['id'], 'bgm_buddhist_peaceful_soft_180s_001')
        self.assertEqual(result['highlightSfx'], [])
        self.assertEqual(result['ambience'][0]['id'], 'amb_temple_birds_morning_peaceful_15s_001')


if __name__ == '__main__':
    unittest.main()
