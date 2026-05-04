#!/usr/bin/env python3
import argparse
import json
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

FILENAME_RE = re.compile(
    r'^(?P<group>bgm|amb|sfx|foley|human|animal)_(?P<category>[a-z0-9]+(?:_[a-z0-9]+)*)_(?P<descriptor>[a-z0-9]+(?:_[a-z0-9]+)*)_(?P<mood>[a-z0-9]+(?:_[a-z0-9]+)*)_(?P<duration>[0-9]+s)_(?P<index>[0-9]{3})\.(?P<ext>mp3|wav|flac)$'
)

GROUP_DIR_MAP = {
    'bgm': 'bgm',
    'amb': 'ambience',
    'sfx': 'sfx',
    'foley': 'foley',
    'human': 'human',
    'animal': 'animal',
}

ALLOWED_CATEGORIES = {
    'bgm': {'news', 'calm', 'buddhist', 'emotional', 'cinematic', 'lofi'},
    'ambience': {'rain', 'forest', 'temple', 'city', 'digital', 'room', 'water'},
    'sfx': {'highlight', 'whoosh', 'click', 'notification', 'riser', 'hit', 'transition'},
    'foley': {'keyboard', 'page', 'footsteps', 'cloth'},
    'human': {'applause', 'breath', 'crowd'},
    'animal': {'bird', 'dog', 'cat'},
}

REQUIRED_FIELDS = {
    'id', 'group', 'category', 'file', 'title', 'description_vi', 'best_for', 'avoid_for',
    'mood', 'duration_ms', 'source_name', 'source_url', 'license', 'attribution_required', 'status'
}


@dataclass
class ValidationResult:
    manifest_assets: int
    files_on_disk: int
    missing_manifest_entries: list[str]
    missing_files: list[str]
    invalid_filenames: list[str]
    missing_required_fields: dict[str, list[str]]
    missing_source_url: list[str]
    missing_license: list[str]
    invalid_categories: list[str]
    duplicate_ids: list[str]
    duration_updates: list[str]
    duration_mismatches: list[str]
    counts_by_group_category: dict[str, int]

    @property
    def ok(self) -> bool:
        return not any([
            self.missing_manifest_entries,
            self.missing_files,
            self.invalid_filenames,
            self.missing_required_fields,
            self.missing_source_url,
            self.missing_license,
            self.invalid_categories,
            self.duplicate_ids,
            self.duration_mismatches,
        ])


def load_manifest(path: Path) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(data, dict) or 'assets' not in data or not isinstance(data['assets'], list):
        raise ValueError(f'Invalid manifest format: {path}')
    return data


def list_audio_files(audio_root: Path) -> list[Path]:
    if not audio_root.exists():
        return []
    return sorted(
        p for p in audio_root.rglob('*')
        if p.is_file() and p.suffix.lower() in {'.mp3', '.wav', '.flac'}
    )


def parse_filename(name: str) -> dict[str, str] | None:
    match = FILENAME_RE.match(name)
    return match.groupdict() if match else None


def ffprobe_duration_ms(audio_path: Path) -> int:
    result = subprocess.run(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(audio_path)],
        capture_output=True,
        text=True,
        check=True,
    )
    seconds = float(result.stdout.strip())
    return int(round(seconds * 1000))


def validate_assets(project_root: Path, write_manifest: bool = True) -> ValidationResult:
    manifest_path = project_root / 'assets' / 'manifest' / 'audio_assets.json'
    audio_root = project_root / 'assets' / 'audio'
    manifest = load_manifest(manifest_path)
    assets = manifest['assets']
    disk_files = list_audio_files(audio_root)
    disk_relative_set = {str(path.relative_to(project_root)).replace('\\', '/') for path in disk_files}

    missing_manifest_entries: list[str] = []
    missing_files: list[str] = []
    invalid_filenames: list[str] = []
    missing_required_fields: dict[str, list[str]] = {}
    missing_source_url: list[str] = []
    missing_license: list[str] = []
    invalid_categories: list[str] = []
    duplicate_ids: list[str] = []
    duration_updates: list[str] = []
    duration_mismatches: list[str] = []
    counts_by_group_category: dict[str, int] = {}
    seen_ids: set[str] = set()
    manifest_file_set: set[str] = set()

    for asset in assets:
        asset_id = str(asset.get('id', '<missing-id>'))
        required_missing = sorted(field for field in REQUIRED_FIELDS if field not in asset)
        if required_missing:
            missing_required_fields[asset_id] = required_missing

        file_rel = str(asset.get('file', ''))
        if file_rel:
            manifest_file_set.add(file_rel)
        file_path = project_root / file_rel if file_rel else None

        if not file_path or not file_path.exists():
            missing_files.append(asset_id)
            continue

        filename_info = parse_filename(file_path.name)
        if not filename_info:
            invalid_filenames.append(file_path.name)
        else:
            expected_group_dir = GROUP_DIR_MAP[filename_info['group']]
            category = str(asset.get('category', ''))
            allowed_categories = ALLOWED_CATEGORIES.get(expected_group_dir, set())
            if category not in allowed_categories:
                invalid_categories.append(f'{asset_id}:{category}')
            counts_by_group_category[f"{expected_group_dir}/{category}"] = counts_by_group_category.get(f"{expected_group_dir}/{category}", 0) + 1

        if not asset.get('source_url'):
            missing_source_url.append(asset_id)
        if not asset.get('license'):
            missing_license.append(asset_id)

        if asset_id in seen_ids:
            duplicate_ids.append(asset_id)
        seen_ids.add(asset_id)

        actual_duration = ffprobe_duration_ms(file_path)
        existing_duration = asset.get('duration_ms')
        if existing_duration in (None, 0, ''):
            asset['duration_ms'] = actual_duration
            duration_updates.append(asset_id)
        elif int(existing_duration) != actual_duration:
            duration_mismatches.append(f'{asset_id}:{existing_duration}!={actual_duration}')

    for path in disk_files:
        rel = str(path.relative_to(project_root)).replace('\\', '/')
        if rel not in manifest_file_set:
            missing_manifest_entries.append(rel)
        if not parse_filename(path.name):
            invalid_filenames.append(path.name)

    if write_manifest and duration_updates:
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    return ValidationResult(
        manifest_assets=len(assets),
        files_on_disk=len(disk_files),
        missing_manifest_entries=sorted(set(missing_manifest_entries)),
        missing_files=sorted(set(missing_files)),
        invalid_filenames=sorted(set(invalid_filenames)),
        missing_required_fields=missing_required_fields,
        missing_source_url=sorted(set(missing_source_url)),
        missing_license=sorted(set(missing_license)),
        invalid_categories=sorted(set(invalid_categories)),
        duplicate_ids=sorted(set(duplicate_ids)),
        duration_updates=sorted(set(duration_updates)),
        duration_mismatches=sorted(set(duration_mismatches)),
        counts_by_group_category=dict(sorted(counts_by_group_category.items())),
    )


def format_report(result: ValidationResult) -> str:
    lines = [
        'Audio Asset Library Validation',
        '',
        f'Manifest assets: {result.manifest_assets}',
        f'Files on disk: {result.files_on_disk}',
        f'Missing manifest entries: {len(result.missing_manifest_entries)}',
        f'Missing files: {len(result.missing_files)}',
        f'Invalid filenames: {len(result.invalid_filenames)}',
        f'Missing source_url: {len(result.missing_source_url)}',
        f'Missing license: {len(result.missing_license)}',
        f'Missing required field groups: {len(result.missing_required_fields)}',
        f'Invalid categories: {len(result.invalid_categories)}',
        f'Duplicate IDs: {len(result.duplicate_ids)}',
        f'Duration updates: {len(result.duration_updates)}',
        f'Duration mismatches: {len(result.duration_mismatches)}',
        '',
    ]
    for key, count in result.counts_by_group_category.items():
        lines.append(f'{key}: {count}')
    if result.counts_by_group_category:
        lines.append('')
    lines.append(f"Result: {'OK' if result.ok else 'WARN'}")
    return '\n'.join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description='Validate audio asset library manifest against files on disk.')
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument('--no-write-manifest', action='store_true', help='Do not write duration_ms updates back to manifest.')
    parser.add_argument('--json', action='store_true', help='Print machine-readable JSON summary.')
    args = parser.parse_args()

    result = validate_assets(Path(args.project_root), write_manifest=not args.no_write_manifest)
    if args.json:
        print(json.dumps({
            'ok': result.ok,
            'manifest_assets': result.manifest_assets,
            'files_on_disk': result.files_on_disk,
            'missing_manifest_entries': result.missing_manifest_entries,
            'missing_files': result.missing_files,
            'invalid_filenames': result.invalid_filenames,
            'missing_required_fields': result.missing_required_fields,
            'missing_source_url': result.missing_source_url,
            'missing_license': result.missing_license,
            'invalid_categories': result.invalid_categories,
            'duplicate_ids': result.duplicate_ids,
            'duration_updates': result.duration_updates,
            'duration_mismatches': result.duration_mismatches,
            'counts_by_group_category': result.counts_by_group_category,
        }, ensure_ascii=False, indent=2))
    else:
        print(format_report(result))
    return 0 if result.ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
