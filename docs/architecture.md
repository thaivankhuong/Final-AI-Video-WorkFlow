# Architecture

This repository follows the simplified local architecture from the plan:

n8n local
→ Execute Command
→ mmx CLI / Python scripts / Remotion CLI
→ generated artifacts + final video

Runtime flow:
1. `segments.json` is the canonical narration input.
2. `scripts/generate_tts.py` creates one MP3 per segment.
3. `scripts/build_timeline.py` measures durations and creates `audio-design.json` + `timeline.json`.
4. `scripts/render_video.py` stages runtime audio files into `tools/remotion/public/runtime/<date>/` and renders `final.mp4` using the local Remotion app in `tools/remotion/`.

Video framework source repositories:
- `video-repos/remotion/` = official Remotion repository cloned locally for synchronization and upstream reference
- `video-repos/hyperframes/` = official Hyperframes repository cloned locally for synchronization and future integration

This version does not implement FastAPI, automatic news scraping, or complex asset selection.
