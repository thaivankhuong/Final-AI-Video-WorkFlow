# Progress

Last updated
- 2026-05-12 11:08 +07

Current focus
- Keep the verified `mmx_editorial` sample stable while growing Phase 2 operator visibility on top of it.

Current state summary
- Intake workflow still runs end-to-end.
- Pipeline V1 still preserves downstream contracts around `scene_plan.json`, TTS, captions, visual/audio manifests, and master timeline.
- MMX parsing is now more defensive:
  - extracts JSON from prose/code fences
  - repairs trailing commas safely
  - writes raw-output / parse-error artifacts for failures
- MMX prompts are slimmer for narration, page planning, and editorial planning.
- Editorial MMX primary pass now only generates `storyArc` and `coreConflict`; deterministic scaffolding still owns the heavy scene contract.
- Deterministic page fallback is currently accepted as sufficient for this milestone.
- Backend now exposes read-only preproduction run visibility from `output/daily-ai-news/...`.
- A first operator web UI now exists for browsing preproduction runs and inspecting artifact paths.
- Preproduction run detail now includes article context, planner warning counts/warnings, and compact scene outline data.
- The operator web UI now renders those richer detail fields for run review.

What is already done
- Locked the architecture:
  - `article/content -> claim_units -> story_beats -> scene_plan_v2 -> scene_plan -> TTS -> caption -> visual/audio -> master_timeline -> render`
- Preserved backward compatibility for downstream scripts reading `scene_plan.json`.
- Switched MMX invocation to `--messages-file`.
- Added unit coverage for MMX prompt slimming, parse/repair behavior, and editorial merge behavior.
- Verified a real sample using the current output layout for `2026-05-11`.
- Added a backend API surface for listing and inspecting verified preproduction runs.
- Added a FastAPI-served static operator page for preproduction run browsing.
- Expanded the preproduction run detail payload so operators can inspect article context, planner warnings, and scene summaries.

Current verified sample run
- date: `2026-05-11`
- runStem: `005__134707__openai__how-enterprises-are-scaling-ai`
- intake pointer:
  - `content/scripts/daily-ai-news/2026-05-11/latest-run.json`
- pipeline root:
  - `output/daily-ai-news/2026-05-11/005__134707__openai__how-enterprises-are-scaling-ai/`
- verified artifacts present:
  - `video_input.json`
  - `scene_plan.json`
  - `tts_manifest.json`
  - `captions/caption_timeline.json`
  - `visual_manifest.json`
  - `selected_audio_plan.json`
  - `master_timeline.json`
  - `final12-05-2026-10-28-44.mp4`
- planner metadata in `scene_plan.json`:
  - `planner.type = mmx_editorial`
  - `planner.stage = editorial_primary`
  - `implementationStatus = implemented`

Current blocker
- No active blocker for the primary `scene_plan.json` path on the verified sample.

Residual risks
- `logs/mmx_planner/` still shows parse-error artifacts for editorial/page retries during verification.
- Need a product decision on whether MMX page-plan reliability is worth hardening further, or whether deterministic page fallback remains acceptable long-term.

What is NOT yet fully confirmed
- The new rendered output still needs human visual/editorial review.
- The first web UI now covers richer read-only detail, but it still lacks artifact preview and operator actions.

Canonical files to inspect first tomorrow
- `.planning/PROGRESS.md`
- `.planning/NEXT_STEPS.md`
- `content/scripts/daily-ai-news/2026-05-11/latest-run.json`
- `output/daily-ai-news/2026-05-11/005__134707__openai__how-enterprises-are-scaling-ai/scene_plan.json`
- `output/daily-ai-news/2026-05-11/005__134707__openai__how-enterprises-are-scaling-ai/master_timeline.json`
- `output/daily-ai-news/2026-05-11/005__134707__openai__how-enterprises-are-scaling-ai/final12-05-2026-10-28-44.mp4`
- `output/daily-ai-news/2026-05-11/005__134707__openai__how-enterprises-are-scaling-ai/logs/mmx_planner/`

Recommended resume point
- Start from `.planning/NEXT_STEPS.md`.
- Active follow-up is no longer “make MMX primary path work”; that target is met on the verified sample.
- The next decision is whether to deepen the UI on top of the preproduction visibility API or harden page-plan MMX retries next.
