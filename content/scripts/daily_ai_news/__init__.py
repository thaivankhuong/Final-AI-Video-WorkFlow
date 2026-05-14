#!/usr/bin/env python3
"""
Daily AI News Intake Workflow.
Fetches from 5 sources, selects the best unused article, generates Vietnamese video script,
and writes TTS-ready segments.

Each run is stored as a unique bundle of files so old outputs are never overwritten.

Run:
    python -m content.scripts.daily_ai_news
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

PROJECT_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(PROJECT_ROOT))

from content.scripts.daily_ai_news.fetch import fetch_all_sources
from content.scripts.daily_ai_news.filter import filter_by_recency
from content.scripts.daily_ai_news.normalizer import normalize_all
from content.scripts.daily_ai_news.scorer import score_articles
from content.scripts.daily_ai_news.script_generator import generate_script
from content.scripts.daily_ai_news.segmenter import split_into_segments
from content.scripts.daily_ai_news.selector import select_best
from content.scripts.daily_ai_news.sources import SOURCE_CONFIG


LOCAL_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
OUTPUT_ROOT = PROJECT_ROOT / "content" / "scripts" / "daily-ai-news"
USED_URLS_PATH = OUTPUT_ROOT / "used-article-urls.json"


def get_day_dir(date: str) -> Path:
    out = OUTPUT_ROOT / date
    out.mkdir(parents=True, exist_ok=True)
    return out


def save_json(path: Path, data) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def slugify(text: str, max_len: int = 72) -> str:
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    text = re.sub(r"-+", "-", text).strip("-")
    return text[:max_len].strip("-") or "untitled"


def next_run_index(day_dir: Path) -> int:
    indexes = []
    for path in day_dir.glob("*.json"):
        match = re.match(r"^(\d{3})__", path.name)
        if match:
            indexes.append(int(match.group(1)))
    for path in day_dir.glob("*.md"):
        match = re.match(r"^(\d{3})__", path.name)
        if match:
            indexes.append(int(match.group(1)))
    return (max(indexes) + 1) if indexes else 1


def build_run_stem(run_index: int, run_time: str, article: dict) -> str:
    source = article.get("source", "unknown")
    title_slug = slugify(article.get("title", "untitled"))
    return f"{run_index:03d}__{run_time}__{source}__{title_slug}"


def load_used_urls() -> set[str]:
    used: set[str] = set()

    if USED_URLS_PATH.exists():
        try:
            data = json.loads(USED_URLS_PATH.read_text(encoding="utf-8"))
            for item in data:
                if isinstance(item, dict) and item.get("url"):
                    used.add(item["url"])
        except Exception:
            pass

    for selected_path in OUTPUT_ROOT.glob("**/*selected-article.json"):
        try:
            data = json.loads(selected_path.read_text(encoding="utf-8"))
            if data.get("url"):
                used.add(data["url"])
        except Exception:
            pass

    return used


def append_used_url(article: dict, run_date: str) -> None:
    items = []
    if USED_URLS_PATH.exists():
        try:
            items = json.loads(USED_URLS_PATH.read_text(encoding="utf-8"))
            if not isinstance(items, list):
                items = []
        except Exception:
            items = []

    url = article.get("url", "")
    if url and not any(isinstance(item, dict) and item.get("url") == url for item in items):
        items.append(
            {
                "runDate": run_date,
                "selectedAt": datetime.now(LOCAL_TZ).isoformat(),
                "url": url,
                "title": article.get("title", ""),
                "source": article.get("source", ""),
                "score": article.get("score"),
            }
        )
        save_json(USED_URLS_PATH, items)


def load_used_articles(max_age_days: int = 7, max_items: int = 20) -> list[dict]:
    cutoff = datetime.now(LOCAL_TZ) - timedelta(days=max_age_days)
    candidates: list[tuple[datetime, dict]] = []

    for selected_path in OUTPUT_ROOT.glob("**/*selected-article.json"):
        try:
            data = json.loads(selected_path.read_text(encoding="utf-8"))
            if not isinstance(data, dict) or not data.get("url"):
                continue

            published_at = data.get("publishedAt")
            selected_at = None
            try:
                selected_at = datetime.fromtimestamp(selected_path.stat().st_mtime, tz=LOCAL_TZ)
            except Exception:
                selected_at = None

            if selected_at is None and published_at:
                try:
                    selected_at = datetime.fromisoformat(str(published_at))
                    if selected_at.tzinfo is None:
                        selected_at = selected_at.replace(tzinfo=LOCAL_TZ)
                    else:
                        selected_at = selected_at.astimezone(LOCAL_TZ)
                except Exception:
                    selected_at = None

            if selected_at is None:
                try:
                    day_name = selected_path.parent.name
                    selected_at = datetime.strptime(day_name, "%Y-%m-%d").replace(tzinfo=LOCAL_TZ)
                except Exception:
                    selected_at = datetime.now(LOCAL_TZ)

            if selected_at >= cutoff:
                candidates.append((selected_at, data))
        except Exception:
            continue

    candidates.sort(key=lambda item: item[0], reverse=True)
    deduped: list[dict] = []
    seen_urls: set[str] = set()
    for _, article in candidates:
        url = article.get("url", "")
        if not url or url in seen_urls:
            continue
        seen_urls.add(url)
        deduped.append(article)
        if len(deduped) >= max_items:
            break
    return deduped


def write_latest_pointer(day_dir: Path, run_stem: str, article: dict, script_path: Path, segments_path: Path, raw_path: Path, selected_path: Path) -> None:
    save_json(
        day_dir / "latest-run.json",
        {
            "runStem": run_stem,
            "selectedAt": datetime.now(LOCAL_TZ).isoformat(),
            "article": {
                "title": article.get("title", ""),
                "url": article.get("url", ""),
                "source": article.get("source", ""),
                "score": article.get("score"),
            },
            "files": {
                "rawNews": raw_path.name,
                "selectedArticle": selected_path.name,
                "script": script_path.name,
                "segments": segments_path.name,
            },
        },
    )


def archive_legacy_flat_files(day_dir: Path) -> None:
    legacy_names = [
        "raw-news.json",
        "selected-article.json",
        "script.md",
        "segments.json",
    ]
    existing = [day_dir / name for name in legacy_names if (day_dir / name).exists()]
    if not existing:
        return

    selected_path = day_dir / "selected-article.json"
    article = {"source": "legacy", "title": "legacy-output"}
    if selected_path.exists():
        try:
            data = json.loads(selected_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                article.update(data)
        except Exception:
            pass

    archive_stem = f"000__legacy__{article.get('source','legacy')}__{slugify(article.get('title','legacy-output'))}"
    for legacy_path in existing:
        archived = day_dir / f"{archive_stem}__{legacy_path.name}"
        if not archived.exists():
            legacy_path.replace(archived)


def main():
    now = datetime.now(LOCAL_TZ)
    today = now.strftime("%Y-%m-%d")
    run_time = now.strftime("%H%M%S")
    day_dir = get_day_dir(today)
    archive_legacy_flat_files(day_dir)

    print(f"[news-intake] Starting daily AI news intake for {today}")
    print(f"[news-intake] Day dir: {day_dir}")

    print("[1/7] Fetching articles from 5 sources...")
    raw_articles = fetch_all_sources()
    print(f"      -> {len(raw_articles)} articles fetched")
    if not raw_articles:
        print("[news-intake] ERROR: No articles fetched. Check network / source URLs.")
        sys.exit(1)

    print("[2/7] Normalizing articles...")
    normalized = normalize_all(raw_articles)
    print(f"      -> {len(normalized)} articles normalized")
    if not normalized:
        print("[news-intake] ERROR: No articles normalized.")
        sys.exit(1)

    print("[3/7] Filtering articles from last 48 hours...")
    filtered = filter_by_recency(normalized, hours=48)
    print(f"      -> {len(filtered)} articles in time window")
    if not filtered:
        print("      WARNING: No recent articles, using all normalized articles.")
        filtered = normalized

    print("[4/7] Scoring articles...")
    used_urls = load_used_urls()
    used_articles = load_used_articles()
    scored = score_articles(filtered, recent_history=used_articles)
    print(f"[5/7] Selecting best unused article... (used URLs: {len(used_urls)}, history articles: {len(used_articles)})")
    for i, a in enumerate(scored[:5]):
        novelty_meta = a.get('novelty_meta', {})
        print(
            f"      [{i+1}] score={a['score']:.2f} | {a['source']} | sim={novelty_meta.get('max_similarity', 0.0):.2f} | {a['title'][:70]}"
        )

    best = select_best(scored, excluded_urls=used_urls)
    print(f"      -> Selected: {best['title'][:100]}")

    run_index = next_run_index(day_dir)
    run_stem = build_run_stem(run_index, run_time, best)
    raw_path = day_dir / f"{run_stem}__raw-news.json"
    selected_path = day_dir / f"{run_stem}__selected-article.json"
    script_path = day_dir / f"{run_stem}__script.md"
    segments_path = day_dir / f"{run_stem}__segments.json"

    save_json(raw_path, {"date": today, "sources": SOURCE_CONFIG, "articles": raw_articles})
    save_json(selected_path, best)
    append_used_url(best, today)

    print("[6/7] Generating Vietnamese video script...")
    script = generate_script(best, target_duration_min=2.0)
    print(f"      -> Script length: {len(script.split())} words")
    script_path.write_text(script, encoding="utf-8")

    print("[7/7] Splitting into TTS-ready segments...")
    segments = split_into_segments(script)
    save_json(
        segments_path,
        {
            "date": today,
            "article_title": best["title"],
            "article_url": best["url"],
            "source": best["source"],
            "script_word_count": len(script.split()),
            "target_duration_min": 2.0,
            "segments": segments,
        },
    )
    print(f"      -> {len(segments)} segments created")

    write_latest_pointer(day_dir, run_stem, best, script_path, segments_path, raw_path, selected_path)

    print(f"\n[news-intake] DONE. Bundle saved with stem: {run_stem}")
    for f in [raw_path, selected_path, script_path, segments_path, day_dir / 'latest-run.json', USED_URLS_PATH]:
        print(f"  {f}")
    return day_dir


if __name__ == "__main__":
    main()
