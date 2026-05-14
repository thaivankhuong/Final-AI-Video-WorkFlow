#!/usr/bin/env python3
"""
Filter articles within a time window (last N hours).
"""

import logging
from datetime import datetime, timezone, timedelta
from typing import Any

logger = logging.getLogger(__name__)


def parse_isopartial(dt_str: str) -> datetime | None:
    """Parse ISO date string, return datetime or None."""
    from dateutil import parser as dateutil_parser
    try:
        return dateutil_parser.parse(dt_str)
    except Exception:
        return None


def is_within_hours(article: dict, hours: int = 48) -> bool:
    """Return True if article.publishedAt is within the last N hours."""
    published_str = article.get("publishedAt", "")
    if not published_str:
        return False

    try:
        # Ensure timezone-aware
        published = parse_isopartial(published_str)
        if published is None:
            return False
        if published.tzinfo is None:
            published = published.replace(tzinfo=timezone.utc)

        now = datetime.now(timezone.utc)
        delta = now - published
        return delta.total_seconds() <= hours * 3600
    except Exception:
        return False


def filter_by_recency(articles: list[dict], hours: int = 48) -> list[dict]:
    """
    Filter articles published within the last N hours.
    Returns filtered list preserving original order.
    """
    filtered = []
    for article in articles:
        if is_within_hours(article, hours):
            filtered.append(article)
        else:
            age_str = article.get("publishedAt", "unknown")
            logger.debug("Skipping old article: %s (%s)", article.get("title", "")[:50], age_str)

    logger.info("filter_by_recency: %d/%d articles within %dh window",
                len(filtered), len(articles), hours)
    return filtered
