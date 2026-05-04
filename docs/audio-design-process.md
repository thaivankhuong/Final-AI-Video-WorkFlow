# Audio Design Process

Command:
`python3 scripts/build_timeline.py --date YYYY-MM-DD`

Outputs:
- `content/scripts/daily-ai-news/YYYY-MM-DD/audio-design.json`
- `content/scripts/daily-ai-news/YYYY-MM-DD/timeline.json`

Current rules:
- One background music file: `assets/music/background/news/bg_001.mp3`
- One intro highlight sound when `needHighlight=true`
- Start timeline at 2000ms for breathing room
- Add each segment duration + `pauseAfterMs` sequentially
- Validate that referenced audio files exist

This matches the plan's “Minimal First Version”.
