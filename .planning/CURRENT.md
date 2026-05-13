# Current Work

Current phase: Phase 4 - Template And Video Assembly
Current task: Workflow step-board and run orchestration implementation
Status: in_progress

## Workspace
- Branch: `development`
- Workspace: repository root
- Backend test command: `pytest tests/backend -q`

## Done
- Bootstrapped `.planning` files for the new platform roadmap
- Added backend package skeleton
- Added settings loader with Postgres default DSN
- Added FastAPI app factory and `/api/v1/health`
- Installed SQLAlchemy, Alembic, psycopg, and declared them in `pyproject.toml`
- Added database engine/session bootstrap with naming convention metadata base
- Added backend bootstrap tests
- Added Alembic baseline for `sources`
- Implemented Source management API: create, list, update, disable
- Added backend tests for Alembic and Source management
- Added `crawl_runs` and `articles` migrations
- Implemented crawl trigger/status API and subprocess runner boundary
- Imported crawled bundle articles into normalized article storage
- Added article list/detail API and dedupe-on-url behavior
- Added summary review persistence, queue API, and review state transitions
- Added crawl run detail API with operator-facing artifact and imported-article visibility
- Added file-backed crawl log visibility in crawl run detail
- Completed Phase 1 backend acceptance slice for ingest, review, and operator visibility
- Hardened MMX JSON parsing to extract fenced/prose-wrapped JSON and repair trailing commas safely
- Added MMX parse-failure debug artifacts for raw output and error reason
- Reduced MMX narration/page/editorial prompt payloads
- Split editorial MMX responsibility so the primary pass now generates only `storyArc` and `coreConflict`, then merges onto deterministic scene scaffolding
- Verified real sample run `2026-05-11 / 005__134707__openai__how-enterprises-are-scaling-ai` now writes `planner.type = mmx_editorial`
- Rebuilt downstream artifacts for the verified MMX sample: TTS, captions, visual manifest, selected audio plan, and master timeline
- Rendered a fresh final video for the verified MMX sample
- Added read-only preproduction run visibility API for operator/UI consumption
- Added first operator web UI at `/ui/preproduction-runs` backed by the preproduction run APIs
- Expanded preproduction run detail with article context, planner warnings, and scene outline visibility
- Updated the operator web UI to render richer run detail instead of artifact paths alone
- Implemented Phase 2 workflow APIs: script draft/revision, TTS render lifecycle, image/music libraries, operator readiness flow
- Implemented Phase 3 workflow APIs: scene draft/revision, preview status, decision flow, accepted scene library
- Implemented Phase 4 workflow APIs: template/revision, assembly validation, render jobs, render history lineage
- Added end-to-end backend tests across Phase 2 -> Phase 3 -> Phase 4
- Added persisted workflow runs, presets, and per-step state for step 0 -> 9 orchestration
- Added step-by-step workflow APIs for run creation, source/manual intake selection, step config/input editing, and step execution
- Reworked Workflow Studio into a pipeline workbench with visible steps, per-step status, config editors, input editors, and run selection

## Next
- Stabilize local runtime startup so the new workflow-runs and workflow-studio surface is the only active UI entry point
- Refine step editors from mixed dedicated-field + JSON editing toward richer form-first controls where needed
- Decide whether to retire the legacy direct-action panels after workflow-runs UX is validated

## First Step Tomorrow
1. `cd G:\ATom-Khuong\Project AI-Video\Final-AI-Video-WorkFlow`
2. Verify `/api/v1/workflow-runs` and `/ui/workflow-studio` against the local runtime instance
3. Continue UX refinement for step editing and checkpoint review

## Blockers
- None

## Verification
- `pytest tests/backend -q`
- `pytest tests/backend/test_workflow_runs_api.py -q`
- `pytest tests/backend/test_phase2_to_phase4_workflow.py -q`
- `pytest tests/test_mmx_output_parsing.py tests/test_mmx_prompts.py tests/test_mmx_editorial_updates.py tests/test_narration_rewrite.py tests/test_page_plan.py tests/test_page_planning.py -q`
