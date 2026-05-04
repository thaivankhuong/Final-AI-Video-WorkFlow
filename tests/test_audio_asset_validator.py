import importlib.util
import json
import tempfile
import unittest
import wave
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPT_PATH = REPO_ROOT / 'scripts' / '00_validate_audio_assets.py'
SPEC = importlib.util.spec_from_file_location('audio_asset_validator', SCRIPT_PATH)
validator = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(validator)


class AudioAssetValidatorTests(unittest.TestCase):
    def create_silent_wav(self, path: Path, duration_seconds: float = 1.0) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        frame_rate = 16000
        frame_count = int(frame_rate * duration_seconds)
        with wave.open(str(path), 'wb') as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(frame_rate)
            wav_file.writeframes(b'\x00\x00' * frame_count)

    def test_validator_fills_missing_duration(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            root = Path(tmp_dir)
            asset_path = root / 'assets' / 'audio' / 'bgm' / 'news' / 'bgm_news_modern_clean_1s_001.wav'
            self.create_silent_wav(asset_path, duration_seconds=1.0)

            manifest_path = root / 'assets' / 'manifest' / 'audio_assets.json'
            manifest_path.parent.mkdir(parents=True, exist_ok=True)
            manifest_path.write_text(json.dumps({
                'version': 1,
                'updated_at': '2026-04-29',
                'assets': [{
                    'id': 'bgm_news_modern_clean_1s_001',
                    'group': 'bgm',
                    'category': 'news',
                    'file': 'assets/audio/bgm/news/bgm_news_modern_clean_1s_001.wav',
                    'title': 'Modern clean news bed',
                    'description_vi': 'Nhạc nền tin tức công nghệ.',
                    'best_for': ['daily_ai_news'],
                    'avoid_for': ['buddhist_story'],
                    'mood': ['clean', 'modern'],
                    'duration_ms': None,
                    'source_name': 'Pixabay',
                    'source_url': 'https://example.com/audio',
                    'license': 'Pixabay Content License',
                    'attribution_required': False,
                    'status': 'approved'
                }]
            }, ensure_ascii=False, indent=2), encoding='utf-8')

            result = validator.validate_assets(root, write_manifest=True)
            self.assertTrue(result.ok)
            self.assertEqual(result.duration_updates, ['bgm_news_modern_clean_1s_001'])

            updated_manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
            self.assertEqual(updated_manifest['assets'][0]['duration_ms'], 1000)

    def test_validator_flags_invalid_filename(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            root = Path(tmp_dir)
            asset_path = root / 'assets' / 'audio' / 'bgm' / 'news' / 'bad-name.wav'
            self.create_silent_wav(asset_path, duration_seconds=1.0)

            manifest_path = root / 'assets' / 'manifest' / 'audio_assets.json'
            manifest_path.parent.mkdir(parents=True, exist_ok=True)
            manifest_path.write_text(json.dumps({'version': 1, 'updated_at': '2026-04-29', 'assets': []}, indent=2), encoding='utf-8')

            result = validator.validate_assets(root, write_manifest=False)
            self.assertIn('bad-name.wav', result.invalid_filenames)
            self.assertIn('assets/audio/bgm/news/bad-name.wav', result.missing_manifest_entries)


if __name__ == '__main__':
    unittest.main()
