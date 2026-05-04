#!/usr/bin/env python3
import argparse
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass
class Selection:
    background_music: dict[str, Any] | None
    highlight_sfx: list[dict[str, Any]]
    ambience: list[dict[str, Any]]

    def to_dict(self) -> dict[str, Any]:
        return {
            'backgroundMusic': self.background_music,
            'highlightSfx': self.highlight_sfx,
            'ambience': self.ambience,
        }


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding='utf-8'))


def normalize_moods(raw_moods: list[str]) -> set[str]:
    values: set[str] = set()
    for item in raw_moods:
        for part in item.split(','):
            part = part.strip().lower()
            if part:
                values.add(part)
    return values


def score_asset(asset: dict[str, Any], preferred_categories: list[str], avoid_terms: list[str], requested_moods: set[str]) -> int:
    score = 0
    category = str(asset.get('category', ''))
    tags = {str(x).lower() for x in asset.get('tags', [])}
    moods = {str(x).lower() for x in asset.get('mood', [])}
    compatible_scene_types = {str(x).lower() for x in asset.get('compatible_scene_types', [])}

    if category in preferred_categories:
        score += 100 - preferred_categories.index(category)
    if category in avoid_terms:
        score -= 1000
    if tags.intersection(avoid_terms):
        score -= 500
    if requested_moods:
        score += 15 * len(requested_moods.intersection(moods))
    if asset.get('loopable'):
        score += 5
    if asset.get('energy') == 'low':
        score += 2
    elif asset.get('energy') == 'medium':
        score += 3
    if compatible_scene_types:
        score += min(len(compatible_scene_types), 3)
    return score


def choose_one(assets: list[dict[str, Any]], preferred_categories: list[str], avoid_terms: list[str], requested_moods: set[str]) -> dict[str, Any] | None:
    candidates = []
    for asset in assets:
        score = score_asset(asset, preferred_categories, avoid_terms, requested_moods)
        candidates.append((score, asset))
    if not candidates:
        return None
    candidates.sort(key=lambda item: (item[0], item[1].get('id', '')), reverse=True)
    return candidates[0][1]


def filter_assets(assets: list[dict[str, Any]], group: str, allowed_statuses: set[str]) -> list[dict[str, Any]]:
    filtered = []
    for asset in assets:
        asset_group = str(asset.get('group', '')).lower()
        status = str(asset.get('status', '')).lower()
        if asset_group != group:
            continue
        if allowed_statuses and status not in allowed_statuses:
            continue
        filtered.append(asset)
    return filtered


def select_assets(
    manifest: dict[str, Any],
    rules: dict[str, Any],
    scene_type: str,
    moods: list[str] | None = None,
    need_highlight: bool = False,
    allow_ambience: bool = True,
) -> dict[str, Any]:
    moods = moods or []
    scene_type_key = scene_type.lower()
    scene_rules = rules.get('scene_type_rules', {}).get(scene_type_key, {})
    default_policy = rules.get('default_policy', {})
    allowed_statuses = {str(x).lower() for x in default_policy.get('selector_status_allowlist', ['approved'])}
    requested_moods = normalize_moods(moods)
    avoid_terms = [str(x).lower() for x in scene_rules.get('avoid', [])]
    assets = manifest.get('assets', [])

    bgm_assets = filter_assets(assets, 'bgm', allowed_statuses)
    sfx_assets = filter_assets(assets, 'sfx', allowed_statuses)
    ambience_assets = filter_assets(assets, 'ambience', allowed_statuses)

    bgm = choose_one(
        bgm_assets,
        preferred_categories=[str(x).lower() for x in scene_rules.get('preferred_bgm', [])],
        avoid_terms=avoid_terms,
        requested_moods=requested_moods,
    )

    highlight_sfx: list[dict[str, Any]] = []
    if need_highlight:
        picked_sfx = choose_one(
            sfx_assets,
            preferred_categories=[str(x).lower() for x in scene_rules.get('preferred_sfx', [])],
            avoid_terms=avoid_terms,
            requested_moods=requested_moods,
        )
        if picked_sfx:
            highlight_sfx.append(picked_sfx)

    ambience: list[dict[str, Any]] = []
    if allow_ambience:
        picked_ambience = choose_one(
            ambience_assets,
            preferred_categories=[str(x).lower() for x in scene_rules.get('preferred_ambience', [])],
            avoid_terms=avoid_terms,
            requested_moods=requested_moods,
        )
        if picked_ambience:
            ambience.append(picked_ambience)

    return Selection(background_music=bgm, highlight_sfx=highlight_sfx, ambience=ambience).to_dict()


def main() -> int:
    parser = argparse.ArgumentParser(description='Select audio assets from manifest + rules without modifying the timeline builder.')
    parser.add_argument('--scene-type', required=True)
    parser.add_argument('--mood', action='append', default=[])
    parser.add_argument('--need-highlight', action='store_true')
    parser.add_argument('--allow-ambience', action='store_true')
    parser.add_argument('--project-root', default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument('--manifest', default=None)
    parser.add_argument('--rules', default=None)
    args = parser.parse_args()

    root = Path(args.project_root)
    manifest_path = Path(args.manifest) if args.manifest else root / 'assets' / 'manifest' / 'audio_assets.json'
    rules_path = Path(args.rules) if args.rules else root / 'assets' / 'config' / 'audio_selection_rules.json'

    selection = select_assets(
        manifest=load_json(manifest_path),
        rules=load_json(rules_path),
        scene_type=args.scene_type,
        moods=args.mood,
        need_highlight=args.need_highlight,
        allow_ambience=args.allow_ambience,
    )
    print(json.dumps(selection, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
