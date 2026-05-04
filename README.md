# Final AI Video Workflow

Local automated video workflow for Vietnamese AI-news videos.

Core stack:
- n8n local orchestrates the pipeline
- mmx CLI generates Vietnamese TTS and optional images/music
- Python scripts build timeline/audio design artifacts
- Remotion renders the final video

Repository layout for video frameworks:
- `tools/remotion/` = local workflow render app currently used to render `final.mp4`
- `video-repos/remotion/` = freshly cloned upstream Remotion repository for reference/sync
- `video-repos/hyperframes/` = freshly cloned upstream Hyperframes repository for reference/sync

Implemented in this version:
- Project folder structure from the plan
- Sample dated content job (`2026-04-29`)
- TTS generator that calls Windows `mmx` from WSL through PowerShell
- Timeline/audio-design builder using `ffprobe`
- Minimal Remotion composition that renders voice, BGM, intro highlight SFX, and subtitles
- Placeholder n8n workflows/templates/docs

Quick start:
1. Review `content/scripts/daily-ai-news/2026-04-29/segments.json`
2. Generate TTS:
   `python3 scripts/generate_tts.py --date 2026-04-29`
3. Build timeline:
   `python3 scripts/build_timeline.py --date 2026-04-29`
4. Install local Remotion app deps:
   `cd tools/remotion && npm install`
5. Render video:
   `python3 scripts/render_video.py --date 2026-04-29`
6. Browse upstream source repos when needed:
   - `video-repos/remotion/`
   - `video-repos/hyperframes/`

Important notes:
- `mmx` is available through Windows Volta, so WSL-native execution fails. This project uses `powershell.exe` to call `mmx`.
- Output audio/video paths follow the date-based naming convention from the plan.
- The first version intentionally keeps audio design simple: one BGM track + one intro highlight SFX.
