#!/usr/bin/env python3
"""
Score articles by multiple factors.
"""

import logging
import re
from collections import Counter
from datetime import datetime, timezone

from dateutil import parser as dateutil_parser

from content.scripts.daily_ai_news.sources import SOURCE_CONFIG

logger = logging.getLogger(__name__)

IMPORTANT_KEYWORDS = [
    "launch", "release", "announce", "introducing", "unveil",
    "breakthrough", "major", "significant", "study", "research",
    "open source", "open-source", "banned", "regulation", "lawsuit",
    "deal", "deals", "partnership", "contract", "acquisition", "acquire",
]
AI_RELEVANCE_KEYWORDS = [
    "gpt", "claude", "gemini", "llm", "model", "ai model",
    "multimodal", "reasoning", "agent", "agents", "copilot", "image generation",
    "video generation", "voice", "speech", "translation", "safety",
    "benchmark", "accuracy", "fine-tune", "rag", "embedding",
    "neural", "transformer", "diffusion", "sora", "chatgpt",
    "deepmind", "openai", "anthropic", "mistral", "llama",
    "stable diffusion", "midjourney", "runway", "veo", "suno",
    "chatbot", "chatbots", "generative ai", "machine learning",
]
LIVE_BLOG_KEYWORDS = [
    "live updates",
    "live blog",
    "that’s a wrap",
    "that's a wrap",
    "ongoing reporting",
    "courtroom",
    "week 1",
    "catch you up",
    "no courtroom updates today",
]
GENERIC_TOPIC_STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "to", "for", "from", "in", "on", "at",
    "is", "are", "was", "were", "be", "been", "being",
    "this", "that", "these", "those", "with", "without", "about",
    "news", "latest", "report", "reporting", "update", "updates",
    "says", "said", "week", "today", "tomorrow", "new",
    "ai", "artificial", "intelligence",
}


def _get_source_meta(source_name: str) -> dict:
    for s in SOURCE_CONFIG:
        if s["name"] == source_name:
            return s
    return {"priority": 5, "video_potential": 1}


def _normalize_text(text: str) -> str:
    text = (text or "").lower()
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"[^a-z0-9\s-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _tokenize_story_text(article: dict) -> list[str]:
    text = " ".join([
        article.get("title", ""),
        article.get("summary", ""),
        article.get("content", "")[:700],
    ])
    tokens = _normalize_text(text).split()
    out: list[str] = []
    for token in tokens:
        if len(token) < 4:
            continue
        if token.isdigit():
            continue
        if token in GENERIC_TOPIC_STOPWORDS:
            continue
        out.append(token)
    return out


def _story_signature(article: dict, top_k: int = 14) -> set[str]:
    tokens = _tokenize_story_text(article)
    if not tokens:
        return set()

    unigram_counts = Counter(tokens)
    bigram_counts = Counter(
        f"{left}_{right}"
        for left, right in zip(tokens, tokens[1:])
        if left != right
    )

    unigram_quota = min(len(unigram_counts), max(8, top_k - 4))
    bigram_quota = min(len(bigram_counts), max(2, top_k - unigram_quota))

    signature: set[str] = set()
    for token, _ in unigram_counts.most_common(unigram_quota):
        signature.add(token)
    for token, _ in bigram_counts.most_common(bigram_quota):
        signature.add(token)
    return signature


def _jaccard_similarity(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    union = a | b
    if not union:
        return 0.0
    return len(a & b) / len(union)


def _max_story_similarity(article: dict, history: list[dict]) -> tuple[float, dict | None]:
    current_signature = _story_signature(article)
    best_similarity = 0.0
    best_match = None
    for older in history:
        similarity = _jaccard_similarity(current_signature, _story_signature(older))
        if similarity > best_similarity:
            best_similarity = similarity
            best_match = older
    return best_similarity, best_match


def score_recency(article: dict) -> float:
    try:
        published_str = article.get("publishedAt", "")
        if not published_str:
            return 0.0
        published = dateutil_parser.parse(published_str)
        if published.tzinfo is None:
            published = published.replace(tzinfo=timezone.utc)
        hours_old = (datetime.now(timezone.utc) - published).total_seconds() / 3600
        if hours_old <= 6:
            return 3.0
        if hours_old <= 24:
            return 2.0
        if hours_old <= 48:
            return 1.0
        return 0.0
    except Exception:
        return 0.0


def score_importance(article: dict) -> float:
    text = f"{article.get('title', '').lower()} {article.get('summary', '').lower()}"
    count = sum(1 for kw in IMPORTANT_KEYWORDS if kw in text)
    return min(2.0, count * 0.5)


def score_ai_relevance(article: dict) -> float:
    title = article.get('title', '').lower()
    summary = article.get('summary', '').lower()
    content = article.get('content', '').lower()[:500]
    text = f"{title} {summary} {content}"

    count = sum(1 for kw in AI_RELEVANCE_KEYWORDS if kw in text)
    score = count * 0.3

    if re.search(r"\bai\b", f"{title} {summary}"):
        score += 0.6
    if re.search(r"\b(chatbot|chatbots|llm|agent|agents|model|models)\b", title):
        score += 0.4

    return min(2.0, round(score, 2))


def score_source_priority(article: dict) -> float:
    p = _get_source_meta(article.get("source", "")).get("priority", 5)
    if p == 1:
        return 2.0
    if p == 2:
        return 1.7
    if p == 3:
        return 1.4
    if p == 4:
        return 1.2
    return 1.0


def score_video_potential(article: dict) -> float:
    meta = _get_source_meta(article.get("source", ""))
    title = article.get("title", "").lower()
    summary = article.get("summary", "").lower()
    content = article.get("content", "").lower()[:700]
    text = f"{title} {summary} {content}"

    video_score = float(meta.get("video_potential", 1))
    easy_words = ["how to", "what is", "explains", "guide", "review", "demo", "vs"]
    for w in easy_words:
        if w in title:
            video_score = min(3.0, video_score + 0.5)
            break

    if len(summary.split()) < 8:
        video_score -= 0.8
    if any(kw in text for kw in LIVE_BLOG_KEYWORDS):
        video_score -= 1.8

    return max(0.2, round(video_score, 2))


def score_novelty(article: dict, recent_history: list[dict] | None = None) -> tuple[float, dict]:
    recent_history = recent_history or []
    if not recent_history:
        return 0.0, {
            "max_similarity": 0.0,
            "same_story": False,
            "matched_title": None,
        }

    max_similarity, matched_article = _max_story_similarity(article, recent_history)
    penalty = 0.0

    if max_similarity >= 0.60:
        penalty -= 3.0
    elif max_similarity >= 0.30:
        penalty -= 2.0
    elif max_similarity >= 0.15:
        penalty -= 1.0

    if matched_article and matched_article.get("source") == article.get("source") and max_similarity >= 0.15:
        penalty -= 0.5

    return penalty, {
        "max_similarity": round(max_similarity, 3),
        "same_story": max_similarity >= 0.15,
        "matched_title": matched_article.get("title") if matched_article else None,
    }


def score_article(article: dict, recent_history: list[dict] | None = None) -> dict:
    s_recency = score_recency(article)
    s_importance = score_importance(article)
    s_ai = score_ai_relevance(article)
    s_source = score_source_priority(article)
    s_video = score_video_potential(article)
    s_novelty, novelty_meta = score_novelty(article, recent_history=recent_history)
    total = s_recency + s_importance + s_ai + s_source + s_video + s_novelty

    return {
        **article,
        "score": round(total, 2),
        "score_breakdown": {
            "recency": round(s_recency, 2),
            "importance": round(s_importance, 2),
            "ai_relevance": round(s_ai, 2),
            "source_priority": round(s_source, 2),
            "video_potential": round(s_video, 2),
            "novelty": round(s_novelty, 2),
        },
        "novelty_meta": novelty_meta,
    }


def score_articles(articles: list[dict], recent_history: list[dict] | None = None) -> list[dict]:
    scored = [score_article(a, recent_history=recent_history) for a in articles]
    scored.sort(key=lambda x: x["score"], reverse=True)
    return scored
