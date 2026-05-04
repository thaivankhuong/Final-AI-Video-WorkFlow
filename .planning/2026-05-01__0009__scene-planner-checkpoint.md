# Scene Planner Checkpoint

Timestamp
- 2026-05-01 00:09 +07

Purpose
- Snapshot để ngày mai chỉ cần mở `.planning` là biết đang làm tới đâu, cái gì đã xong, cái gì đang kẹt.

## Current milestone
- Hoàn tất refactor Scene Planner theo hướng B:
  - `mmx_editorial` là primary architecture path
  - heuristic chỉ còn là fallback + validator
  - không còn hardcode entity/topic-specific rules trong automation engine

## Current real status
- Architecture: done
- Contract compatibility: done
- Intermediate planning artifacts: done
- Downstream compatibility through `master_timeline.json`: verified on sample run
- MMX primary-path stability: not done yet

## Verified sample run
- date: `2026-04-30`
- runStem: `001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender`
- root:
  - `output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/`

## Verified files in sample run
- `video_input.json`
- `claim_units.json`
- `story_beats.json`
- `scene_plan_v2.json`
- `scene_plan.json`
- `tts_manifest.json`
- `captions/caption_timeline.json`
- `visual_manifest.json`
- `selected_audio_plan.json`
- `master_timeline.json`

## What the planner output currently says
Trong `scene_plan.json` của sample run:
- `planner.type = heuristic_editorial_fallback`
- `planner.stage = fallback`
- fallback reason đã được ghi vào planner metadata

Ý nghĩa:
- flow fallback hoạt động đúng
- schema/validator/compiler đang nối với nhau đúng
- nhưng MMX chưa trả JSON đủ sạch để giữ được primary path đến cuối

## The blocker to solve next
- Harden MMX output reliability trong `scripts/02_build_scene_plan.py`

## Tomorrow's first action
1. Đọc `.planning/PROGRESS.md`
2. Đọc `.planning/NEXT_STEPS.md`
3. Mở sample run `2026-04-30`
4. Tiếp tục Phase 8 trong `.planning/TASKS.md`

## Definition of success for next session
- chạy lại `python3 scripts/02_build_scene_plan.py --date 2026-04-30 --planner mmx_editorial`
- output `scene_plan.json` có:
  - `planner.type = mmx_editorial`
  - không còn fallback
- downstream từ TTS tới `master_timeline.json` vẫn pass

## Notes
- File này là checkpoint lịch sử, không thay cho `PROGRESS.md`.
- Entry points ngày mai vẫn là:
  - `.planning/PROGRESS.md`
  - `.planning/NEXT_STEPS.md`
  - `.planning/TASKS.md`
