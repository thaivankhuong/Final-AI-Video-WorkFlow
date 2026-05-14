#!/usr/bin/env python3
"""
Source configuration for the 5 AI news sources.
Priority: The Verge = 1 (preferred), MIT = 2, OpenAI = 3, Anthropic = 4, Google = 5.

`url` = canonical source page from the product requirement.
`fetch_url` = practical machine-readable endpoint when different.
"""

SOURCE_CONFIG = [
    {
        "name": "theverge",
        "label": "The Verge",
        "url": "https://www.theverge.com/ai-artificial-intelligence",
        "fetch_url": "https://www.theverge.com/ai-artificial-intelligence",
        "type": "html-listing",
        "priority": 1,
        "video_potential": 3,
    },
    {
        "name": "mit",
        "label": "MIT Technology Review",
        "url": "https://www.technologyreview.com/topic/artificial-intelligence/",
        "fetch_url": "https://www.technologyreview.com/topic/artificial-intelligence/feed",
        "type": "rss",
        "priority": 2,
        "video_potential": 2,
    },
    {
        "name": "openai",
        "label": "OpenAI News",
        "url": "https://openai.com/news/",
        "fetch_url": "https://openai.com/news/rss.xml",
        "type": "rss",
        "priority": 3,
        "video_potential": 2,
    },
    {
        "name": "anthropic",
        "label": "Anthropic News",
        "url": "https://www.anthropic.com/news",
        "fetch_url": "https://www.anthropic.com/sitemap.xml",
        "type": "sitemap-news",
        "priority": 4,
        "video_potential": 2,
    },
    {
        "name": "google",
        "label": "Google AI Blog",
        "url": "https://blog.google/innovation-and-ai/technology/ai/",
        "fetch_url": "https://blog.google/innovation-and-ai/technology/ai/rss/",
        "type": "rss",
        "priority": 5,
        "video_potential": 1,
    },
]
