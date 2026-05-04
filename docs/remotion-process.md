# Remotion Process

Workflow render app used right now:
- `tools/remotion/`

Upstream Remotion source repo cloned for sync/reference:
- `video-repos/remotion/`

Install local render app dependencies:
`cd tools/remotion && npm install`

Render:
`python3 scripts/render_video.py --date YYYY-MM-DD`

What happens:
- Copies referenced audio into `tools/remotion/public/runtime/YYYY-MM-DD/`
- Adjusts timeline props to web-safe static paths
- Calls `npx remotion render src/index.ts DailyAiNews ...` inside `tools/remotion/`
- Saves video under `output/videos/daily-ai-news/YYYY-MM-DD/final.mp4`
