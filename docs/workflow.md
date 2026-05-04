# Workflow

Minimal v1 workflow:
1. Prepare a dated folder under `content/scripts/daily-ai-news/YYYY-MM-DD/`.
2. Write `segments.json` in Vietnamese.
3. Run TTS generation per segment.
4. Build timeline and audio design.
5. Render a simple Remotion video.
6. Save outputs under `output/videos/daily-ai-news/YYYY-MM-DD/`.

Planned future steps:
- n8n scheduled news ingestion
- article summarization + translation
- image generation per segment
- automated music/SFX selection
- upload/export automation
