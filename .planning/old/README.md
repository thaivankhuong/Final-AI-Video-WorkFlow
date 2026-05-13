# .planning

Mục tiêu của bộ này:
- đơn giản để dùng hằng ngày
- đủ thông tin để không mất ngữ cảnh giữa các session
- bám project thật, không bám bản nháp chung chung
- lấy TTS làm timeline backbone cho media pipeline

Cách dùng nhanh:
1. Mở `PROGRESS.md` để biết đang tới đâu
2. Mở `NEXT_STEPS.md` để biết nên làm gì tiếp theo
3. Mở `COMMANDS.md` để biết lệnh chạy thật
4. Mở `TASKS.md` để tick/cập nhật hạng mục
5. Mở `SPEC.md` nếu cần nhớ mục tiêu, contract, output

Thứ tự ưu tiên đọc ở các session sau:
- `.planning/PROGRESS.md`
- `.planning/NEXT_STEPS.md`
- `.planning/COMMANDS.md`
- `.planning/TASKS.md`
- `.planning/SPEC.md`

Bộ file hiện có:
- `README.md`      : cách dùng bộ planning này
- `SPEC.md`        : mục tiêu, contract, output, rule
- `TASKS.md`       : checklist công việc
- `PROGRESS.md`    : snapshot trạng thái hiện tại
- `COMMANDS.md`    : lệnh chạy, lệnh kiểm tra, file cần mở
- `NEXT_STEPS.md`  : việc nên làm tiếp theo theo thứ tự

Nguyên tắc:
- không ghi đè lịch sử run quan trọng
- ưu tiên update `PROGRESS.md` và `TASKS.md` sau mỗi mốc lớn
- mọi workflow chạy thật phải có command rõ trong `COMMANDS.md`
- `latest-run.json` là pointer vào intake bundle mới nhất
- `video_input.json` là input canonical của production pipeline
- `scene_plan.json` là semantic plan
- `master_timeline.json` là execution/render plan
- TTS không phải bước phụ; TTS là timeline backbone
