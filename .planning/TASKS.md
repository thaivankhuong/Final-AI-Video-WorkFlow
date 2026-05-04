# Tasks

Legend
- [ ] pending
- [~] in progress
- [x] done
- [-] skipped / later

## Phase 1 - News intake core
- [x] Fetch 5 AI news sources
- [x] Normalize articles to one schema
- [x] Filter articles in last 48 hours
- [x] Score articles and select best one
- [x] Skip previously used article URLs
- [x] Generate Vietnamese script with MMX
- [x] Split script into TTS-ready segments
- [x] Save each run as versioned bundle
- [x] Add latest-run pointer

## Phase 2 - Production contracts / planning
- [x] Chốt `latest-run bundle -> video_input.json` architecture
- [x] Chốt `scene_plan.json` là semantic plan
- [x] Chốt `master_timeline.json` là execution/render plan
- [x] Chốt nguyên tắc `TTS = timeline backbone`
- [x] Cập nhật bộ `.planning` theo kiến trúc mới

## Phase 3 - Pipeline implementation V1
- [x] Add `scripts/01_build_video_input.py`
- [x] Add `scripts/02_build_scene_plan.py`
- [x] Add `scripts/03_generate_tts.py`
- [x] Add `scripts/04_build_caption_timeline.py`
- [x] Add `scripts/05_build_visual_manifest.py`
- [x] Add `scripts/06_select_audio_assets.py`
- [x] Add `scripts/07_build_master_timeline.py`
- [x] Add `scripts/09_render_video.py`
- [x] Run full end-to-end pipeline on sample run `2026-04-29`
- [-] Review output quality and refine scene/audio heuristics

## Phase 4 - Reliability / workflow polish
- [-] Add daily manifest file listing all runs
- [-] Add explicit no-fresh-article stop mode
- [-] Improve content cleaning for noisy sources
- [-] Add better caption quality / word-level alignment
- [-] Add image generation per scene if needed

## Phase 5 - n8n integration
- [-] Add n8n Execute Command step
- [-] Use `latest-run.json` as handoff pointer
- [-] Read pipeline outputs from `output/pipeline/...`
- [-] Decide rerun behavior in n8n (same day / twice a day)

## Phase 6 - Publishing / automation
- [-] Add notification flow
- [-] Add publishing flow if needed
- [-] Add scheduled cleanup / retention rules

## Phase 7 - Scene Planner MVP editorial

### 7.1 - Contract lock + planner modes
- [x] Read `scripts/02_build_scene_plan.py` and lock exact legacy `scene_plan.json` contract that downstream already consumes
- [x] Read `scripts/03_generate_tts.py` and confirm which scene fields are hard-required by TTS stage
- [x] Read `scripts/05_build_visual_manifest.py` and confirm which `visualPlan` fields must remain backward-compatible
- [x] Read `scripts/06_select_audio_assets.py` and confirm which `audioPolicy` fields must remain backward-compatible
- [x] Read `scripts/07_build_master_timeline.py` and confirm which scene metadata fields are propagated downstream
- [x] Patch `scripts/02_build_scene_plan.py` parser to support planner modes: `heuristic`, `mmx`, `heuristic_editorial`, `mmx_editorial`
- [x] Default planner switched to `mmx_editorial`

### 7.2 - New package scaffolding
- [x] Create `scripts/scene_planner/__init__.py`
- [x] Create `scripts/scene_planner/constants.py`
- [x] Add shared constants for scene count, duration limits, pause defaults, caption defaults, and allowed `visualPlan.type` values

### 7.3 - Claim units artifact
- [x] Create `scripts/scene_planner/claim_units.py`
- [x] Add `normalize_text(text)` helper in `scripts/scene_planner/claim_units.py`
- [x] Add sentence split helper in `scripts/scene_planner/claim_units.py`
- [x] Add heuristic scoring function for candidate claims in `scripts/scene_planner/claim_units.py`
- [x] Implement `extract_claim_units(video_input)` in `scripts/scene_planner/claim_units.py`
- [x] Make `claim_units.py` pull source material from `video_input.json` title, summary, and `narration.segments[]`
- [x] Emit per-claim metadata: `claimId`, `claimText`, `sourceSegmentIndexes`, `confidence`, `tags`
- [x] Add fallback logic in `claim_units.py` so low-quality extraction still produces usable claims
- [x] Save `claim_units.json` into the run output directory from `scripts/02_build_scene_plan.py`

### 7.4 - Story beats artifact
- [x] Create `scripts/scene_planner/story_beats.py`
- [x] Add target scene count function in `story_beats.py` based on script length and claim density
- [x] Define beat taxonomy in `story_beats.py`: `hook`, `setup`, `escalation`, `evidence`, `contradiction`, `twist`, `implication`, `payoff`, `ending`
- [x] Implement deterministic beat ordering in `story_beats.py` for 8-10 micro-scenes
- [x] Assign one or more `claimIds` to each beat in `story_beats.py`
- [x] Assign `targetDurationMs` per beat with rule `hook <= 5000ms`, typical beats `3000-6000ms`, hard max `8000ms`
- [x] Emit beat metadata needed by compiler: `beatId`, `beatType`, `goal`, `claimIds`, `targetDurationMs`, `emotion`, `tensionLevel`
- [x] Save `story_beats.json` into the run output directory from `scripts/02_build_scene_plan.py`

### 7.5 - Editorial scene plan compiler
- [x] Create `scripts/scene_planner/editorial_scene_plan.py`
- [x] Add mapping from `beatType` to legacy-compatible `sceneType` in `editorial_scene_plan.py`
- [x] Add `default_tts_for_editorial(scene_type)` in `editorial_scene_plan.py`
- [x] Add `default_visual_for_editorial(scene_type)` in `editorial_scene_plan.py`
- [x] Add `default_audio_policy_for_editorial(scene_type)` in `editorial_scene_plan.py`
- [x] Add heuristic spoken-text rewrite function in `editorial_scene_plan.py` that turns claims/beats into spoken Vietnamese, not article prose
- [x] Add headline generator in `editorial_scene_plan.py` for `screenText` with max 2 lines and max 5-6 words per line
- [x] Add duration block compiler in `editorial_scene_plan.py` for `estimatedDurationMs`, `actualVoiceDurationMs`, and `pauseAfterMs`
- [x] Compile backward-compatible scene fields in `editorial_scene_plan.py`: `sceneId`, `sceneIndex`, `sceneType`, `purpose`, `contentSummary`, `spokenText`, `screenText`, `duration`, `tts`, `captionPlan`, `visualPlan`, `audioPolicy`
- [x] Add additive editorial metadata in `editorial_scene_plan.py`: `retentionRole`, `retentionGoal`, `emotionTarget`, `visualBeatEveryMs`, `patternInterrupt`, `energyCurve`, `headlineStrength`, `CTAOpportunity`, `factSource`
- [x] Restrict emitted `visualPlan.type` to whitelist: `text_plus_background`, `headline_card`, `text_panel`, `highlight_card`, `summary_card`, `cta_card`
- [x] Keep caption compatibility in `editorial_scene_plan.py`: `mode=phrase_highlight`, `maxLines=2`, `maxWordsPerLine=6`
- [x] Compile final enhanced `scene_plan.json` from `video_input.json + claim_units.json + story_beats.json`
- [x] Add `scene_plan_v2.json` as intermediate artifact, while keeping `scene_plan.json` as downstream canonical file

### 7.6 - Validation + fallback
- [x] Create `scripts/scene_planner/validate_scene_plan.py`
- [x] Add validator for scene count range 8-10 in `validate_scene_plan.py`
- [x] Add validator for duration rules in `validate_scene_plan.py`
- [x] Add validator for caption compatibility fields in `validate_scene_plan.py`
- [x] Add validator for `visualPlan.type` whitelist in `validate_scene_plan.py`
- [x] Add validator for required `audioPolicy` fields in `validate_scene_plan.py`
- [x] Add validator for `factSource` presence and claim traceability in `validate_scene_plan.py`
- [x] Add soft warnings for weak headlines / article-like spoken text in `validate_scene_plan.py`
- [x] In `scripts/02_build_scene_plan.py`, fallback from `mmx_editorial -> heuristic_editorial -> heuristic` when validation fails
- [x] In `scripts/02_build_scene_plan.py`, persist planner metadata and fallback reason into `scene_plan.json`
- [x] Remove article-specific / entity-specific hardcoded keyword routing from scene planner logic

### 7.7 - MMX editorial mode
- [x] Create `scripts/scene_planner/mmx_prompt.py`
- [x] Add MMX editorial prompt that explicitly asks for 8-10 micro-scenes, hook < 5s, spoken Vietnamese, headline-style `screenText`, and factual accuracy
- [x] Parse MMX output back into the exact same enhanced scene schema expected by validator/compiler
- [x] Reuse validator before saving MMX editorial output
- [x] Switch MMX call to `--messages-file` instead of inline prompt argument

### 7.8 - Smoke test commands
- [x] Run `python3 scripts/02_build_scene_plan.py --date 2026-04-30 --planner heuristic_editorial`
- [x] Verify new artifacts exist for the run: `claim_units.json`, `story_beats.json`, `scene_plan_v2.json`, `scene_plan.json`
- [x] Verify editorial `scene_plan.json` no longer maps 1:1 to the original 5 narration segments
- [x] Verify editorial `scene_plan.json` has 8-10 micro-scenes and first scene target duration <= 5000ms
- [x] Run downstream artifact build through `scripts/07_build_master_timeline.py` for date `2026-04-30`
- [x] Manually confirm sample run produced planner metadata with recorded fallback reason
- [-] Confirm stable success of primary MMX path without fallback
- [-] Re-render final video for `2026-04-30` after MMX primary path is stable

## Phase 8 - MMX reliability hardening
- [~] Tighten MMX response contract so output is strict JSON-only
- [ ] Reduce payload size sent into MMX editorial planner
- [ ] Add safe JSON repair layer before full fallback
- [ ] Improve raw MMX output logging for parse failures
- [ ] Re-run `python3 scripts/02_build_scene_plan.py --date 2026-04-30 --planner mmx_editorial`
- [ ] Verify `scene_plan.json` has `planner.type = mmx_editorial`
- [ ] Re-run downstream pipeline from TTS to `master_timeline.json`
- [ ] Render and review a fresh final video only after MMX primary path succeeds
