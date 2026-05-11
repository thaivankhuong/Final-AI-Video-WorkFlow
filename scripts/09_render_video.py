#!/usr/bin/env python3
import argparse
import json
import shutil
import subprocess
from datetime import datetime
from pathlib import Path
from pipeline_common import get_pipeline_dir, load_json, save_json

def copy_audio(src: Path, dest_dir: Path) -> str:
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / src.name
    shutil.copy2(src, target)
    return target.name


def pick_template_id(timeline: dict, pipeline_dir: Path) -> str:
    authoring_result_path = pipeline_dir / 'renderer_authoring_result.json'
    if authoring_result_path.exists():
        authoring_result = load_json(authoring_result_path)
        if 'templateId' in authoring_result:
            return authoring_result['templateId']
            
    template_id = str(timeline.get('templateId') or '').strip()
    if template_id:
        return template_id
    raise RuntimeError("No templateId found in timeline or renderer_authoring_result.json")


def build_remotion_props(
    *,
    timeline: dict,
    project_root: Path,
    runtime_audio_dir: Path,
    pipeline_dir: Path,
    date_key: str,
    run_stem: str,
) -> dict:
    bgm = timeline['audio'].get('backgroundMusic')
    if not bgm:
        raise RuntimeError('No background music selected in master_timeline.json')
    bgm_src = project_root / bgm['file']
    bgm_name = copy_audio(bgm_src, runtime_audio_dir)

    remotion_props = {
        'videoId': timeline['videoId'],
        'title': timeline['title'],
        'language': timeline.get('language', 'vi'),
        'format': timeline.get('format', 'short'),
        'templateId': pick_template_id(timeline, pipeline_dir),
        'totalDurationMs': timeline['totalDurationMs'],
        'article': timeline.get('article', {}),
        'renderPlan': timeline.get('renderPlan'),
        'audio': {
            'backgroundMusic': {
                'webSrc': f'/runtime/{date_key}/{run_stem}/{bgm_name}',
                'volumeWhenVoiceDb': bgm.get('duck_under_voice_db', -28),
                'volumeWhenNoVoiceDb': bgm.get('recommended_volume_db', -24),
                'fadeInMs': 1200,
                'fadeOutMs': 1500,
            },
            'segments': [],
        },
        'scenes': [],
        'output': timeline['output'],
    }

    for scene in timeline['scenes']:
        tts_src = project_root / scene['voice']['file']
        tts_name = copy_audio(tts_src, runtime_audio_dir)
        caption_payload = load_json(project_root / scene['captions']['captionFile'])
        voice_payload = dict(scene.get('voice', {}))
        voice_payload['sourceFile'] = scene['voice']['file']
        voice_payload['file'] = f'/runtime/{date_key}/{run_stem}/{tts_name}'

        segment = {
            'id': scene['sceneId'],
            'sceneId': scene['sceneId'],
            'text': scene['screenText'] or scene['spokenText'],
            'spokenText': scene.get('spokenText'),
            'screenText': scene.get('screenText'),
            'ttsPath': scene['voice']['file'],
            'webSrc': f'/runtime/{date_key}/{run_stem}/{tts_name}',
            'startMs': scene['startMs'],
            'endMs': scene.get('endMs'),
            'durationMs': scene['voice']['durationMs'],
            'pauseAfterMs': scene['pauseAfterMs'],
            'needHighlight': bool(scene['audio']['highlightSfx']),
            'captionMode': caption_payload.get('mode', scene['captions'].get('mode', 'phrase_v1')),
            'captions': caption_payload.get('phrases', []),
            'sceneType': scene.get('sceneType'),
            'headlineText': scene.get('screenText'),
            'bodyText': scene.get('spokenText'),
            'visual': scene.get('visual', {}),
            'pageVisuals': scene.get('pageVisuals', []),
            'sfx': [],
            'voice': voice_payload,
        }
        for sfx in scene['audio']['highlightSfx']:
            sfx_src = project_root / sfx['file']
            if not sfx_src.exists():
                print(f"[warn] Missing SFX asset, skipping: {sfx_src}")
                continue

            sfx_name = copy_audio(sfx_src, runtime_audio_dir)
            segment['sfx'].append(
                {
                    'type': 'highlight',
                    'path': sfx['file'],
                    'webSrc': f'/runtime/{date_key}/{run_stem}/{sfx_name}',
                    'atMs': sfx['atMs'],
                    'volumeDb': sfx['volumeDb'],
                }
            )
        remotion_props['audio']['segments'].append(segment)
        remotion_props['scenes'].append(segment)

    def sanitize_render_plan(render_plan: dict | None, runtime_audio_dir: Path, date_key: str, run_stem: str) -> dict | None:
        if not isinstance(render_plan, dict):
            return render_plan

        def sanitize_page(page: dict) -> None:
            if not isinstance(page, dict):
                return
            sanitized_cues = []
            for cue in page.get('audioCues', []) or []:
                if not isinstance(cue, dict):
                    continue
                cue_file = cue.get('file') or cue.get('webSrc') or cue.get('path') or cue.get('src')
                if not cue_file:
                    continue
                cue_str = str(cue_file)
                if cue_str.startswith('/runtime/') or cue_str.startswith('http://') or cue_str.startswith('https://'):
                    sanitized_cues.append(cue)
                    continue
                cue_path = project_root / cue_str
                if cue_path.exists():
                    runtime_audio_dir.mkdir(parents=True, exist_ok=True)
                    dest_name = cue_path.name
                    dest = runtime_audio_dir / dest_name
                    if not dest.exists():
                        shutil.copy2(cue_path, dest)
                    cue['file'] = f'/runtime/{date_key}/{run_stem}/{dest_name}'
                    cue['webSrc'] = f'/runtime/{date_key}/{run_stem}/{dest_name}'
                    sanitized_cues.append(cue)
                else:
                    print(f"[warn] Missing renderPlan audio cue, skipping: {cue_path}")
            page['audioCues'] = sanitized_cues

        for scene in render_plan.get('scenes', []):
            if not isinstance(scene, dict):
                continue
            for page in scene.get('pages', []):
                sanitize_page(page)

        for page in render_plan.get('pages', []):
            sanitize_page(page)

        return render_plan

    remotion_props['renderPlan'] = sanitize_render_plan(
        remotion_props.get('renderPlan'), runtime_audio_dir, date_key, run_stem
    )
    return remotion_props
def build_output_path(project_root: Path, relative_video_path: str, exported_at: datetime) -> Path:
    base_output_path = project_root / relative_video_path
    timestamp = exported_at.strftime('%d-%m-%Y-%H-%M-%S')
    return base_output_path.with_name(f'final{timestamp}.mp4')


def main() -> int:
    parser = argparse.ArgumentParser(description='Stage runtime assets and render final video from master_timeline.json.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    latest = load_json(project_root / 'content' / 'scripts' / 'daily-ai-news' / args.date / 'latest-run.json')
    pipeline_dir = get_pipeline_dir(project_root, args.date, latest['runStem'])
    timeline_path = pipeline_dir / 'master_timeline.json'
    timeline = load_json(timeline_path)

    remotion_root = project_root / 'tools' / 'remotion'
    runtime_audio_dir = remotion_root / 'public' / 'runtime' / args.date / latest['runStem']
    runtime_audio_dir.mkdir(parents=True, exist_ok=True)

    remotion_props = build_remotion_props(
        timeline=timeline,
        project_root=project_root,
        runtime_audio_dir=runtime_audio_dir,
        pipeline_dir=pipeline_dir,
        date_key=args.date,
        run_stem=latest['runStem'],
    )

    exported_at = datetime.now()
    output_path = build_output_path(project_root, timeline['output']['videoPath'], exported_at)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path = project_root / timeline['output']['metadataPath']
    metadata_path.parent.mkdir(parents=True, exist_ok=True)

    props_path = pipeline_dir / 'remotion_props.json'
    save_json(props_path, remotion_props)
    command = ['npx', 'remotion', 'render', 'src/index.ts', pick_template_id(timeline, pipeline_dir), str(output_path), '--props', str(props_path)]
    result = subprocess.run(command, cwd=remotion_root, text=True)
    if result.returncode != 0:
        raise SystemExit(result.returncode)

    metadata = {
        'date': args.date,
        'runStem': latest['runStem'],
        'videoId': timeline['videoId'],
        'title': timeline['title'],
        'templateId': pick_template_id(timeline, pipeline_dir),
        'sceneCount': len(timeline['scenes']),
        'exportedAt': exported_at.isoformat(),
        'videoPath': str(output_path.relative_to(project_root)),
        'timelinePath': str(timeline_path.relative_to(project_root)),
        'remotionPropsPath': str(props_path.relative_to(project_root)),
    }
    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'output': str(output_path), 'metadata': str(metadata_path), 'props': str(props_path), 'templateId': pick_template_id(timeline, pipeline_dir)}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
