# CLAUDE.md (AI Agent Instructions & Master Guide)

## 1. Tổng quan kiến trúc (Architecture)
Hệ thống tự động hoàn toàn chia làm 2 Phase:
- **Phase 1 (Data Fetching)**: Cào tin từ 5 nguồn AI -> Lọc bài hay nhất -> Dùng AI tóm tắt tiếng Việt -> Chia Segments.
- **Phase 2 (Video Pipeline)**: Đọc Segments -> Gọi TTS -> Phân tích Timeline/Caption -> Chọn Audio -> Code-gen giao diện Video bằng AI -> Render MP4.

## 2. Cấu trúc thư mục cốt lõi
- `content/scripts/daily_ai_news/`: Code Python chạy Phase 1 (Cào và xử lý text).
- `scripts/`: Code Python chạy Phase 2 (Pipeline 01->09 dựng video).
- `content/scripts/daily-ai-news/YYYY-MM-DD/`: Nơi chứa TOÀN BỘ output (Text, Audio, Config) sinh ra mỗi ngày.
- `tools/remotion/`: Source code React/Remotion để render video cuối.

## 3. Quy trình chạy thực tế
### Phase 1: Lấy tin
- Lệnh chạy: `python3 -m content.scripts.daily_ai_news`
- File quan trọng sinh ra: `raw-news.json`, `selected-article.json`, `script.md`, `segments.json`.
- Chìa khóa: Nó sinh ra file `latest-run.json` làm con trỏ (pointer) báo hiệu bundle mới nhất để Phase 2 biết đường đọc.

### Phase 2: Dựng Video
- Lệnh chạy: `python run_full_workflow.py` (chạy tuần tự từ 01 -> 09).
- Luồng dữ liệu: Đọc `latest-run.json` -> `01_build_video_input` -> `02_build_scene_plan` -> `03_generate_tts` -> `04_build_caption_timeline` -> `05_build_visual_manifest` -> `06_select_audio` -> `07_build_master_timeline` -> `08_generate_remotion` (AI tự viết code React component theo master timeline) -> `09_render_video` (Xuất file MP4).

---

## Behavioral guidelines
(These bias toward caution over speed. For trivial tasks, use judgment.)

### 1. Think Before Coding
**Don't assume. Don't hide confusion. Surface tradeoffs.**
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First
**Minimum code that solves the problem. Nothing speculative.**
- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.
Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes
**Touch only what you must. Clean up only your mess.**
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.
When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.
The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution
**Define success criteria. Loop until verified.**
Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
`1. [Step] → verify: [check]`
`2. [Step] → verify: [check]`

Strong success criteria let you loop independently. Weak criteria require constant clarification.
