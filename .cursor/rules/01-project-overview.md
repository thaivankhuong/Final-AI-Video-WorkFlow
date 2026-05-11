# Project Overview

Hệ thống tự động 2 Phase cho video AI news tiếng Việt.

## Architecture
- **Phase 1 (Data Fetching)**: Cào tin từ 5 nguồn AI -> Lọc bài hay nhất -> AI tóm tắt tiếng Việt -> Chia Segments.
- **Phase 2 (Video Pipeline)**: Đọc Segments -> TTS -> Timeline/Caption -> Chọn Audio -> AI code-gen Remotion -> Render MP4.

## Core Directories
- `content/scripts/daily_ai_news/`: Code Phase 1.
- `scripts/`: Code Phase 2 (01_build_video_input.py -> 09_render_video.py).
- `content/scripts/daily-ai-news/YYYY-MM-DD/`: Output ngày (raw-news.json, selected-article.json, script.md, segments.json, latest-run.json).
- `tools/remotion/`: Source React/Remotion render.
- `output/pipeline/daily-ai-news/`: Artifacts pipeline.
- `output/videos/daily-ai-news/`: MP4 cuối.

## Key Commands
- Phase 1: `python -m content.scripts.daily_ai_news`
- Full workflow: `python run_full_workflow.py [--date YYYY-MM-DD]`

## Data Pointers
- `latest-run.json` (trong ngày folder): Chứa `runStem`, `files` (selectedArticle, segments, script, rawNews). Phase 2 dùng `resolve_latest_run` từ `pipeline_common.py` để đọc.
- Mỗi run có `runStem` riêng, output tách biệt.

## Helpers (pipeline_common.py)
- `load_json`, `save_json`
- `resolve_latest_run(project_root, date)`
- `get_pipeline_dir`, `get_video_output_dir`
- `ffprobe_duration_ms`, `to_windows_path`, `parse_mmx_json_output`

Follow CLAUDE.md behavioral guidelines: simplicity, surgical, goal-driven.