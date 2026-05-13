# Workflow Runtime Guide

## Active development runtime

Only one active runtime should be used during development:

- branch/workspace: `development`
- start command: `powershell -ExecutionPolicy Bypass -File .\scripts\run_ui.ps1`

The helper script does three things:

1. sets `DATABASE_URL=sqlite:///./dev-ui.sqlite3`
2. runs `alembic upgrade head`
3. frees port `3012` and starts `uvicorn`

## Architecture split

### Legacy runner

This is the old one-click execution path. It still exists for compatibility.

- `run_full_workflow.py`
- `backend/full_workflow/*`

Behavior:
- run intake + steps `01..09` in one sequence
- minimal status model
- good for quick smoke runs

### Workflow workbench

This is the new primary orchestration layer.

- `backend/workflow_runs/*`
- `backend/ui/static/workflow-studio.*`

Behavior:
- create per-run pipeline state
- visible steps `0..9`
- edit per-step config
- edit per-step input snapshot
- run step-by-step
- presets for reuse

## Existing pipeline scripts

The core step engines are still the original scripts:

- `scripts/01_build_video_input.py`
- `scripts/02_build_scene_plan.py`
- `scripts/03_generate_tts.py`
- `scripts/04_build_caption_timeline.py`
- `scripts/05_build_visual_manifest.py`
- `scripts/06_select_audio_assets.py`
- `scripts/07_build_master_timeline.py`
- `scripts/08_generate_remotion_renderer.py`
- `scripts/09_render_video.py`

The new workbench does not replace them. It orchestrates them.

## Main UI entry points

- `http://127.0.0.1:3012/`
- `http://127.0.0.1:3012/ui/preproduction-runs`
- `http://127.0.0.1:3012/ui/workflow-studio`

