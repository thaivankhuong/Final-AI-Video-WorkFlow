#!/usr/bin/env python3
import argparse
from pathlib import Path

from pipeline_common import get_pipeline_dir, load_json, now_iso, resolve_latest_run, save_json


def main() -> int:
    parser = argparse.ArgumentParser(description='Build video_input.json from latest-run bundle.')
    parser.add_argument('--date', required=True)
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    args = parser.parse_args()

    project_root = Path(args.project_root)
    bundle = resolve_latest_run(project_root, args.date)
    article = load_json(bundle['selectedArticlePath'])
    segments = load_json(bundle['segmentsPath'])

    payload = {
        'version': 1,
        'generatedAt': now_iso(),
        'run': {
            'date': args.date,
            'runStem': bundle['runStem'],
            'selectedAt': bundle['latest']['selectedAt'],
            'latestRunPointer': str(bundle['latestPath'].relative_to(project_root)),
        },
        'article': {
            'title': article['title'],
            'url': article['url'],
            'source': article['source'],
            'publishedAt': article.get('publishedAt'),
            'score': article.get('score'),
            'summary': article.get('summary'),
        },
        'narration': {
            'language': 'vi-VN',
            'scriptWordCount': segments.get('script_word_count'),
            'targetDurationMin': segments.get('target_duration_min'),
            'segments': [
                {
                    'index': segment['index'],
                    'text': segment['text'],
                    'startWord': segment.get('start_word', 0),
                    'wordCount': segment.get('word_count', 0),
                    'estimatedDurationSec': segment.get('estimated_duration_sec', 0),
                }
                for segment in segments.get('segments', [])
            ],
        },
        'sourceFiles': {
            'selectedArticle': str(bundle['selectedArticlePath'].relative_to(project_root)),
            'segments': str(bundle['segmentsPath'].relative_to(project_root)),
            'scriptMd': str(bundle['scriptPath'].relative_to(project_root)),
            'rawNews': str(bundle['rawNewsPath'].relative_to(project_root)),
        },
    }

    pipeline_dir = get_pipeline_dir(project_root, args.date, bundle['runStem'])
    out_path = pipeline_dir / 'video_input.json'
    save_json(out_path, payload)
    print(out_path)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
