# Next Steps

Last updated
- 2026-05-01 00:09 +07

## Current active step
1. Ổn định MMX output reliability cho `scripts/02_build_scene_plan.py`
   - mục tiêu: để `mmx_editorial` trả JSON hợp lệ và pass validator ổn định
   - đây là bước đang làm dở và là ưu tiên số 1

## Why this is the next step
- Kiến trúc B đã chốt xong.
- Fallback chain đã hoạt động.
- Điểm nghẽn hiện tại không còn là schema hay compatibility.
- Điểm nghẽn là MMX output malformed JSON trong sample run `2026-04-30`.

## Exact resume flow for next session
1. Đọc `.planning/PROGRESS.md`
2. Mở sample run này:
   - `output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/`
3. Kiểm tra planner metadata trong:
   - `scene_plan.json`
   - `scene_plan_v2.json`
4. Làm tiếp reliability hardening cho MMX theo thứ tự ưu tiên dưới đây.

## Priority order

### Priority 1 - Harden MMX JSON output
1. Siết response contract của prompt
   - nhấn mạnh JSON only
   - không markdown
   - không prose ngoài object
   - tránh field dư
2. Giảm payload gửi vào MMX
   - chỉ gửi fields thật sự cần cho editorial planning
   - hạn chế text dài không cần thiết
3. Thêm lớp parse/repair mỏng trước khi reject hoàn toàn
   - chỉ repair JSON cấu trúc nhẹ nếu an toàn
   - nếu repair fail thì mới fallback
4. Log rõ raw MMX output và parse failure reason để debug nhanh hơn

### Priority 2 - Re-run planner verification
5. Chạy lại:
   - `python3 scripts/02_build_scene_plan.py --date 2026-04-30 --planner mmx_editorial`
6. Xác nhận trong `scene_plan.json`:
   - `planner.type = mmx_editorial`
   - không còn `planner.stage = fallback`
7. Xác nhận artifacts vẫn hợp lệ:
   - `claim_units.json`
   - `story_beats.json`
   - `scene_plan_v2.json`
   - `scene_plan.json`

### Priority 3 - Re-run downstream after planner passes
8. Chạy lại các bước downstream cho cùng date:
   - `scripts/03_generate_tts.py`
   - `scripts/04_build_caption_timeline.py`
   - `scripts/05_build_visual_manifest.py`
   - `scripts/06_select_audio_assets.py`
   - `scripts/07_build_master_timeline.py`
9. Nếu mọi thứ ổn, mới cân nhắc render lại video cho `2026-04-30`

## Definition of done for current milestone
- `mmx_editorial` tạo được `scene_plan_v2.json` hợp lệ
- compile ra `scene_plan.json` hợp lệ
- `planner.type` trong output là `mmx_editorial`, không phải fallback
- downstream vẫn chạy không vỡ contract

## If there is only time for one thing tomorrow
- Chỉ làm bước này: sửa để MMX output JSON sạch hơn và re-run `02_build_scene_plan.py`.
