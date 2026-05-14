#!/usr/bin/env python3
"""
Select the best-scored article.
Supports excluding URLs and de-prioritizing repeated story topics.
"""

import logging

logger = logging.getLogger(__name__)


def select_best(
    scored_articles: list[dict],
    excluded_urls: set[str] | None = None,
    allow_same_story_fallback: bool = True,
    same_story_threshold: float = 0.15,
) -> dict:
    """
    Return the top-scored article whose URL is not excluded.
    Prefer articles that do not strongly overlap with recently used stories.
    If all remaining candidates look like the same story, fall back to the
    best repeated-story candidate.
    """
    if not scored_articles:
        raise ValueError("No articles to select from")

    excluded_urls = excluded_urls or set()
    fresh_candidates: list[dict] = []
    same_story_candidates: list[dict] = []

    for article in scored_articles:
        url = article.get("url", "")
        if url and url in excluded_urls:
            continue

        novelty_meta = article.get("novelty_meta", {})
        max_similarity = float(novelty_meta.get("max_similarity", 0.0) or 0.0)

        if max_similarity >= same_story_threshold:
            same_story_candidates.append(article)
        else:
            fresh_candidates.append(article)

    if fresh_candidates:
        best = fresh_candidates[0]
        logger.info(
            "Selected fresh-topic article: score=%.2f | %s",
            best.get("score", 0.0),
            best.get("title", "")[:80],
        )
        return best

    if allow_same_story_fallback and same_story_candidates:
        best = same_story_candidates[0]
        logger.warning(
            "No fresh-topic candidate found; falling back to repeated-story article: score=%.2f | %s | matched=%s",
            best.get("score", 0.0),
            best.get("title", "")[:80],
            best.get("novelty_meta", {}).get("matched_title"),
        )
        return best

    best = scored_articles[0]
    logger.warning(
        "All candidate URLs were already used; falling back to top-scored article: %s",
        best.get("title", "")[:80],
    )
    return best
