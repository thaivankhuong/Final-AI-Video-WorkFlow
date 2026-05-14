#!/usr/bin/env python3
"""
Fetch articles from configured news sources.
Returns source-specific raw dicts that normalizer.py standardizes.
"""

from __future__ import annotations

import logging
import re
from typing import Any
from urllib.parse import urljoin

import feedparser
import httpx
from bs4 import BeautifulSoup

from content.scripts.daily_ai_news.sources import SOURCE_CONFIG

logger = logging.getLogger(__name__)
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; DailyAiNewsBot/1.0)"}
RSS_LIMIT = 30


def _clean_text(text: str) -> str:
    return " ".join((text or "").split())


def _is_boilerplate_paragraph(text: str) -> bool:
    lowered = text.lower()
    boilerplate_markers = [
        "posts from this author",
        "posts from this topic",
        "daily email digest",
        "see all",
        "homepage feed",
    ]
    return any(marker in lowered for marker in boilerplate_markers)


def fetch_rss(url: str, source_name: str, limit: int = RSS_LIMIT) -> list[dict[str, Any]]:
    articles: list[dict[str, Any]] = []
    try:
        feed = feedparser.parse(url)
        for entry in getattr(feed, "entries", [])[:limit]:
            articles.append({
                "source": source_name,
                "raw": dict(entry),
            })
        logger.info("[%s] fetched %d rss entries", source_name, len(articles))
    except Exception as e:
        logger.warning("[%s] RSS fetch failed: %s", source_name, e)
    return articles


def _extract_page_content(url: str) -> tuple[str, str, str]:
    page = httpx.get(url, timeout=20, follow_redirects=True, headers=HEADERS)
    page.raise_for_status()
    soup = BeautifulSoup(page.text, "html.parser")

    title = ""
    og_title = soup.find("meta", attrs={"property": "og:title"})
    if og_title and og_title.get("content"):
        title = _clean_text(og_title["content"])
    if not title and soup.title:
        title = _clean_text(soup.title.get_text(" ", strip=True))

    desc = ""
    og_desc = soup.find("meta", attrs={"property": "og:description"})
    if og_desc and og_desc.get("content"):
        desc = _clean_text(og_desc["content"])
    if not desc:
        meta_desc = soup.find("meta", attrs={"name": "description"})
        if meta_desc and meta_desc.get("content"):
            desc = _clean_text(meta_desc["content"])

    published = ""
    meta_time = soup.find("meta", attrs={"property": "article:published_time"})
    if meta_time and meta_time.get("content"):
        published = meta_time["content"].strip()
    if not published:
        time_el = soup.find("time")
        if time_el and time_el.get("datetime"):
            published = time_el["datetime"].strip()

    paragraphs = []
    for p in soup.select("article p") or soup.select("main p"):
        txt = _clean_text(p.get_text(" ", strip=True))
        if txt and not _is_boilerplate_paragraph(txt):
            paragraphs.append(txt)
    content = "\n\n".join(paragraphs[:8])
    summary = desc or (paragraphs[0] if paragraphs else "")
    return title, published, summary, content


def fetch_theverge_listing(url: str, source_name: str, limit: int = 12) -> list[dict[str, Any]]:
    articles: list[dict[str, Any]] = []
    try:
        resp = httpx.get(url, timeout=20, follow_redirects=True, headers=HEADERS)
        resp.raise_for_status()

        hrefs = re.findall(r'href="(/[^"]+)"', resp.text)
        candidates: list[str] = []
        seen: set[str] = set()
        for href in hrefs:
            if not href.startswith(("/ai-artificial-intelligence/", "/tech/")):
                continue
            if any(skip in href for skip in ["/authors/", "/rss/", "/2025/", "/2024/"]):
                continue
            full = urljoin(url, href)
            if full not in seen:
                seen.add(full)
                candidates.append(full)
            if len(candidates) >= limit:
                break

        for full_url in candidates:
            try:
                title, published, summary, content = _extract_page_content(full_url)
                if not title:
                    continue
                articles.append({
                    "source": source_name,
                    "raw": {
                        "title": title,
                        "link": full_url,
                        "published": published,
                        "summary": summary,
                        "content": [{"value": content or summary}],
                    },
                })
            except Exception as inner:
                logger.warning("[%s] failed article %s: %s", source_name, full_url, inner)

        logger.info("[%s] fetched %d articles from listing", source_name, len(articles))
    except Exception as e:
        logger.warning("[%s] listing fetch failed: %s", source_name, e)
    return articles


def fetch_anthropic_from_sitemap(url: str, source_name: str, limit: int = 12) -> list[dict[str, Any]]:
    articles: list[dict[str, Any]] = []
    try:
        resp = httpx.get(url, timeout=20, follow_redirects=True, headers=HEADERS)
        resp.raise_for_status()
        matches = re.findall(r"<url>\s*<loc>(.*?)</loc>\s*<lastmod>(.*?)</lastmod>", resp.text, re.S)
        news_urls = [(loc.strip(), lastmod.strip()) for loc, lastmod in matches if "/news/" in loc]
        news_urls.sort(key=lambda x: x[1], reverse=True)

        for loc, lastmod in news_urls[:limit]:
            try:
                title, _, summary, content = _extract_page_content(loc)
                if not title:
                    continue
                articles.append({
                    "source": source_name,
                    "raw": {
                        "title": title,
                        "link": loc,
                        "published": lastmod,
                        "summary": summary,
                        "content": [{"value": content or summary}],
                    },
                })
            except Exception as inner:
                logger.warning("[%s] failed page %s: %s", source_name, loc, inner)

        logger.info("[%s] fetched %d articles from sitemap", source_name, len(articles))
    except Exception as e:
        logger.warning("[%s] sitemap fetch failed: %s", source_name, e)
    return articles


def fetch_all_sources() -> list[dict[str, Any]]:
    all_articles: list[dict[str, Any]] = []

    for source in SOURCE_CONFIG:
        name = source["name"]
        fetch_url = source.get("fetch_url", source["url"])
        source_type = source.get("type", "rss")

        if source_type == "rss":
            articles = fetch_rss(fetch_url, name)
        elif source_type == "html-listing":
            articles = fetch_theverge_listing(fetch_url, name)
        elif source_type == "sitemap-news":
            articles = fetch_anthropic_from_sitemap(fetch_url, name)
        else:
            articles = []
            logger.warning("[%s] unsupported source type: %s", name, source_type)

        all_articles.extend(articles)

    return all_articles
