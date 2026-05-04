# AI Daily News -> Video Pipeline Spec

Project root
- `/home/atom/Project/Final-AI-Video-WorkFlow`

## 1) Mục tiêu hiện tại
- Giữ nguyên workflow `daily_ai_news` đang chạy được
- Dùng output bundle của intake workflow làm input cho media pipeline
- Sinh pipeline video theo từng run cụ thể, không ghi đè chồng lên nhau
- Lấy TTS per scene làm timeline backbone
- Để caption, visual, BGM/SFX, và render đều bám theo duration thật của TTS

## 2) Hai lớp dữ liệu
### A. Editorial intake layer
Source of truth:
- `content/scripts/daily-ai-news/YYYY-MM-DD/latest-run.json`

Bundle liên quan:
- `NNN__HHMMSS__source__slug__selected-article.json`
- `NNN__HHMMSS__source__slug__segments.json`
- `NNN__HHMMSS__source__slug__script.md`

Ghi chú:
- `script.md` là human-readable artifact
- `segments.json` mới là narration input machine-readable

### B. Video production layer
Canonical contracts:
- `video_input.json`      : normalized input built from latest-run bundle
- `scene_plan.json`       : semantic scene plan
- `tts_manifest.json`     : real TTS outputs + duration + subtitle file paths
- `caption_timeline.json` : caption timing output
- `visual_manifest.json`  : visual plan resolved to actual scene duration
- `selected_audio_plan.json` : audio asset selections
- `master_timeline.json`  : final execution/render contract

## 3) Backbone principle
- TTS không phải bước phụ
- TTS là timeline backbone
- Video, caption, audio nền và SFX phải bám theo duration thật của TTS
- Không build final timeline chỉ từ estimated duration

## 4) Current intake workflow facts
- Thu thập tin AI từ 5 nguồn
- Mỗi lần chạy chọn 1 bài tốt nhất chưa dùng trước đó
- Sinh script tiếng Việt
- Tách script thành segments cho TTS
- Lưu mỗi lần chạy thành một bundle riêng, không ghi đè file cũ

Sources:
1. The Verge AI
2. MIT Technology Review AI
3. OpenAI News
4. Anthropic News
5. Google AI Blog

Source priority:
- The Verge
- MIT -> OpenAI -> Anthropic -> Google

Selection rules:
- Chỉ xét bài trong 48 giờ gần nhất
- Score theo recency / importance / AI relevance / source priority / video potential
- Không chọn lại URL đã dùng trước đó
- Hiện tại vẫn có thể fallback về top article cũ nếu hết bài mới

## 5) Production artifact layout
Per run output root:
- `output/pipeline/daily-ai-news/YYYY-MM-DD/<runStem>/`

Expected files:
- `video_input.json`
- `scene_plan.json`
- `tts/scene_001.mp3` ...
- `tts/scene_001.srt` ...
- `tts_manifest.json`
- `captions/caption_timeline.json`
- `visual_manifest.json`
- `selected_audio_plan.json`
- `master_timeline.json`

Video output:
- `output/videos/daily-ai-news/YYYY-MM-DD/<runStem>/final.mp4`
- `output/videos/daily-ai-news/YYYY-MM-DD/<runStem>/metadata.json`

## 6) Script order to implement/run
1. `scripts/01_build_video_input.py`
2. `scripts/02_build_scene_plan.py`
3. `scripts/03_generate_tts.py`
4. `scripts/04_build_caption_timeline.py`
5. `scripts/05_build_visual_manifest.py`
6. `scripts/06_select_audio_assets.py`
7. `scripts/07_build_master_timeline.py`
8. `scripts/09_render_video.py`

## 7) Non-goals for current MVP
- chưa tối ưu word-level karaoke đẹp hoàn chỉnh
- chưa làm image generation per scene
- chưa làm forced alignment nâng cao
- chưa publish/notify tự động
- chưa tích hợp n8n hoàn chỉnh
