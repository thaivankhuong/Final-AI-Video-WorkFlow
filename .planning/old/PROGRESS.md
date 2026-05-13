# Progress

Last updated
- 2026-05-01 00:09 +07

Current focus
- Ổn định Scene Planner theo kiến trúc B: `mmx_editorial` là đường chính, heuristic chỉ còn là fallback + validator.

Current state summary
- Intake workflow local Python vẫn chạy được end-to-end.
- Pipeline V1 theo xương sống TTS vẫn giữ nguyên contract downstream.
- Đã refactor Scene Planner theo hướng editorial-first, generic-first.
- Đã loại bỏ hardcode article/entity/topic-specific trong scene planner automation.
- Đã thêm artifacts trung gian cho planning layer:
  - `claim_units.json`
  - `story_beats.json`
  - `scene_plan_v2.json`
- `scene_plan.json` vẫn là output canonical cho downstream hiện tại.
- Default planner hiện tại trong code là `mmx_editorial`.
- Nếu MMX output lỗi hoặc validate fail, pipeline fallback về `heuristic_editorial_fallback`.

What is already done
- Chốt lại kiến trúc đúng:
  - `article/content -> claim_units -> story_beats -> scene_plan_v2 -> scene_plan -> TTS -> caption -> visual/audio -> master_timeline -> render`
- Giữ backward compatibility cho downstream scripts đang đọc `scene_plan.json`.
- Đã tách validator cho `scene_plan_v2` và `scene_plan.json` legacy-compatible.
- Đã đổi MMX invocation sang `--messages-file` để tránh lỗi escaping/argument từ PowerShell.
- Đã verify syntax Python của pipeline scripts.
- Đã verify sample planner build cho ngày `2026-04-30` chạy xong pipeline planning/downstream artifacts.

Current verified sample run
- date: `2026-04-30`
- runStem: `001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender`
- intake pointer:
  - `content/scripts/daily-ai-news/2026-04-30/latest-run.json`
- pipeline root:
  - `output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/`
- verified artifacts present:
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
- current scene count in verified sample: `10`
- planner metadata in `scene_plan.json`:
  - `planner.type = heuristic_editorial_fallback`
  - `planner.stage = fallback`
  - fallback reason recorded in file

Current blocker
- Kiến trúc đã đúng, nhưng MMX chưa ổn định ở bước trả JSON sạch.
- Ở sample run `2026-04-30`, MMX bị malformed JSON nên rơi fallback.
- Nghĩa là: design đúng, fallback hoạt động đúng, nhưng chưa đạt mục tiêu “MMX editorial là primary path chạy ổn định”.

What is NOT yet fully confirmed
- Chưa xác nhận sample run `2026-04-30` đã render ra final video mới ở `output/videos/daily-ai-news/2026-04-30/...`.
- Chất lượng editorial của MMX path chưa được xác nhận vì sample hiện đang fallback.

Canonical files to inspect first tomorrow
- `.planning/PROGRESS.md`
- `.planning/NEXT_STEPS.md`
- `.planning/TASKS.md`
- `content/scripts/daily-ai-news/2026-04-30/latest-run.json`
- `output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/scene_plan.json`
- `output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/scene_plan_v2.json`

Recommended resume point
- Bắt đầu từ `.planning/NEXT_STEPS.md`.
- Task active tiếp theo là: harden MMX output reliability để `mmx_editorial` thực sự chạy được như primary planner.
