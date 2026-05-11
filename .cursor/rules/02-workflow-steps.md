# Phase 2 Workflow Steps

Chạy tuần tự 9 scripts sau Phase 1 (hoặc dùng `python run_full_workflow.py`).

Mỗi step dùng `resolve_latest_run` + ghi vào `get_pipeline_dir(date, runStem)`.

## Steps

1. **01_build_video_input.py**  
   Đọc `latest-run.json` -> Chuẩn bị video input bundle (segments, article).

2. **02_build_scene_plan.py**  
   Tạo scene plan chi tiết từ segments (visual layout per segment).

3. **03_generate_tts.py**  
   Gọi mmx TTS (Windows via powershell) cho narration audio. Output .wav per segment.

4. **04_build_caption_timeline.py**  
   Phân tích TTS audio -> Build caption/timeline (words, timings).

5. **05_build_visual_manifest.py**  
   Tạo manifest visuals (images, clips) per scene.

6. **06_select_audio_assets.py**  
   Chọn BGM, SFX assets phù hợp.

7. **07_build_master_timeline.py**  
   Merge: master timeline (audio tracks + visuals + captions + timings).

8. **08_generate_remotion_renderer.py**  
   AI code-gen React/Remotion component (DailyAiNews*.tsx) theo master timeline.

9. **09_render_video.py**  
   Install deps nếu cần, render final MP4 từ Remotion.

## Output
- Pipeline artifacts: `output/pipeline/daily-ai-news/YYYY-MM-DD/runStem/`
- Final video: `output/videos/daily-ai-news/YYYY-MM-DD/runStem/final.mp4`

Luôn kiểm tra latest-run.json trước khi chạy step riêng lẻ.