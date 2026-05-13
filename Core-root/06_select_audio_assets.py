#!/usr/bin/env python3
import argparse
import importlib.util
from pathlib import Path

from pipeline_common import get_pipeline_dir, load_json, save_json


def load_selector_module(project_root: Path):
    script_path = project_root / 'scripts' / 'audio_asset_selector.py'
    spec = importlib.util.spec_from_file_location('audio_asset_selector', script_path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


def main() -> int:
    parser = argparse.ArgumentParser(description='Select audio assets for each scene from manifest + rules.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    scene_plan = load_json(pipeline_dir / 'scene_plan.json')
    manifest = load_json(project_root / 'assets' / 'manifest' / 'audio_assets.json')
    rules = load_json(project_root / 'assets' / 'config' / 'audio_selection_rules.json')
    selector = load_selector_module(project_root)

    scenes = []
    global_bgm = None
    for scene in scene_plan['scenes']:
        selection = selector.select_assets(
            manifest=manifest,
            rules=rules,
            scene_type=scene['audioPolicy']['selectorSceneType'],
            moods=scene['audioPolicy'].get('targetMoods', []),
            need_highlight=scene['audioPolicy'].get('needHighlightSfx', False),
            allow_ambience=scene['audioPolicy'].get('allowAmbience', False),
        )
        if global_bgm is None and selection.get('backgroundMusic'):
            global_bgm = selection['backgroundMusic']
        scenes.append({
            'sceneId': scene['sceneId'],
            'selection': selection,
            'resolvedPlacements': {
                'highlightSfx': [
                    {
                        'assetId': item['id'],
                        'file': item['file'],
                        'atSceneOffsetMs': 250,
                        'volumeDb': item.get('recommended_volume_db', -16),
                        'reason': 'scene emphasis',
                    }
                    for item in selection.get('highlightSfx', [])
                ],
                'ambience': [
                    {
                        'assetId': item['id'],
                        'file': item['file'],
                        'volumeDb': item.get('duck_under_voice_db', item.get('recommended_volume_db', -30)),
                    }
                    for item in selection.get('ambience', [])
                ],
            },
        })

    payload = {
        'version': 1,
        'videoAudio': {
            'backgroundMusic': global_bgm,
        },
        'sceneSelections': scenes,
    }
    save_json(pipeline_dir / 'selected_audio_plan.json', payload)
    print(pipeline_dir / 'selected_audio_plan.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
