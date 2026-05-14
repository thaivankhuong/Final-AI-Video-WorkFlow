#!/usr/bin/env python3
"""
Normalize raw fetched articles into a standard schema.
Schema:
  - title
  - url
  - source
  - publishedAt
  - summary
  - content
  - raw
"""

from __future__ import annotations

import logging
import re
from html import unescape
from typing import Any

from dateutil import parser as dateutil_parser

logger = logging.getLogger(__name__)

MEDIA_TAG_RE = re.compile(r"\[\s*Media\s*:[^\]]*\]", re.IGNORECASE)
PROMO_PATTERNS = (
    re.compile(r"\bA free daily digest of the news that matters most\.?", re.IGNORECASE),
    re.compile(r"\bSubscribe to.*$", re.IGNORECASE),
)


def _safe_get(value: Any, *keys: Any, default: Any = "") -> Any:
    current = value
    for key in keys:
        if isinstance(current, dict):
            current = current.get(key, default)
        elif isinstance(current, list) and isinstance(key, int):
            if 0 <= key < len(current):
                current = current[key]
            else:
                return default
        else:
            return default
    return current if current not in (None, "") else default


def _strip_html(text: str) -> str:
    text = unescape(text or "")
    text = re.sub(r"<[^>]+>", " ", text)
    return " ".join(text.split()).strip()


def _clean_feed_text(text: str) -> str:
    cleaned = _strip_html(text)
    cleaned = MEDIA_TAG_RE.sub(' ', cleaned)
    for pattern in PROMO_PATTERNS:
        cleaned = pattern.sub(' ', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip(' .')
    return cleaned


def _parse_date(raw: Any) -> str:
    if not raw:
        return ""
    try:
        return dateutil_parser.parse(str(raw)).isoformat()
    except Exception:
        return ""


def _content_from_raw(raw: dict, summary: str) -> str:
    content_value = _safe_get(raw, "content", 0, "value", default="")
    if not content_value:
        content_value = _safe_get(raw, "description", default="")
    if not content_value:
        content_value = summary
    return _clean_feed_text(str(content_value))[:4000]


def _normalize_common(raw: dict, source: str) -> dict | None:
    title = _strip_html(str(_safe_get(raw, "title", default="")))
    link = str(_safe_get(raw, "link", default="")).strip()
    summary_raw = _safe_get(raw, "summary", default="") or _safe_get(raw, "description", default="")
    summary = _clean_feed_text(str(summary_raw))[:500]
    published = (
        _safe_get(raw, "published", default="")
        or _safe_get(raw, "updated", default="")
        or _safe_get(raw, "pubDate", default="")
    )
    content = _content_from_raw(raw, summary)

    if not title or not link:
        return None

    return {
        "title": title,
        "url": link,
        "source": source,
        "publishedAt": _parse_date(published),
        "summary": summary,
        "content": content,
        "raw": raw,
    }


def _normalize_theverge(raw: dict) -> dict | None:
    return _normalize_common(raw, "theverge")


def _normalize_mit(raw: dict) -> dict | None:
    return _normalize_common(raw, "mit")


def _normalize_openai(raw: dict) -> dict | None:
    return _normalize_common(raw, "openai")


def _normalize_anthropic(raw: dict) -> dict | None:
    return _normalize_common(raw, "anthropic")


def _normalize_google(raw: dict) -> dict | None:
    return _normalize_common(raw, "google")


NORMALIZERS = {
    "theverge": _normalize_theverge,
    "mit": _normalize_mit,
    "openai": _normalize_openai,
    "anthropic": _normalize_anthropic,
    "google": _normalize_google,
}


def normalize(raw_article: dict) -> dict | None:
    source_name = raw_article.get("source", "")
    normalizer = NORMALIZERS.get(source_name)
    if not normalizer:
        logger.warning("No normalizer for source: %s", source_name)
        return None

    try:
        return normalizer(raw_article["raw"])
    except Exception as e:
        logger.warning("Normalize failed for %s: %s", source_name, e)
        return None


def normalize_all(raw_articles: list[dict]) -> list[dict]:
    results = []
    for raw in raw_articles:
        normalized = normalize(raw)
        if normalized:
            results.append(normalized)
    return results
