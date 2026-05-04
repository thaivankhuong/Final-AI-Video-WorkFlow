# Scene Planner Layer MVP Plan

> Mục tiêu: nâng `scene_plan.json` từ kiểu developer mode lên editor mode nhưng vẫn tương thích pipeline hiện tại.

## 1. Goal

Build một Scene Planner MVP theo hướng retention-first cho short-form AI news:
- input vẫn là `video_input.json`
- output cuối vẫn là `scene_plan.json`
- thêm planning artifacts trung gian để cải thiện hook, pacing, spokenText, screenText
- không phá các bước downstream đang dùng `scene_plan.json`

Canonical project root:
- `/home/atom/Project/Final-AI-Video-WorkFlow`

Canonical run path:
- `/home/atom/Project/Final-AI-Video-WorkFlow/output/pipeline/daily-ai-news/<date>/<runStem>/`

---

## 2. Why this MVP exists

Hiện tại repo đang có flow:
- `video_input.json -> scene_plan.json -> TTS -> captions -> visual_manifest -> master_timeline -> render`

Điểm yếu hiện tại:
- `scripts/02_build_scene_plan.py` map gần như `1 narration segment = 1 scene`
- scene dài 12s–32s
- hook yếu
- `spokenText` giống văn viết
- `screenText` là transcript bị cắt ngắn, không phải headline
- chưa có retention metadata đủ tốt

MVP này sửa đúng chỗ đó, nhưng không đổi contract downstream ngay.

---

## 3. Non-goals

MVP này không làm:
- không redesign renderer
- không forced alignment bằng WhisperX
- không generate image/video assets
- không thay `scene_plan.json` bằng contract hoàn toàn mới
- không đổi numbering pipeline chính đang chạy

---

## 4. Compatibility rule

Rule quan trọng nhất:
- file cuối downstream vẫn phải là:
  - `/home/atom/Project/Final-AI-Video-WorkFlow/output/pipeline/daily-ai-news/<date>/<runStem>/scene_plan.json`

`scene_plan.json` mới phải giữ được các field downstream đang dùng:
- `sceneId`
- `sceneIndex`
- `sceneType`
- `spokenText`
- `screenText`
- `duration.estimatedDurationMs`
- `duration.pauseAfterMs`
- `tts`
- `captionPlan`
- `visualPlan`
- `audioPolicy`

Các script hiện phụ thuộc:
- `scripts/03_generate_tts.py`
- `scripts/04_build_caption_timeline.py`
- `scripts/05_build_visual_manifest.py`
- `scripts/06_select_audio_assets.py`
- `scripts/07_build_master_timeline.py`

---

## 5. MVP architecture

New flow:

`video_input.json`
-> `claim_units.json`
-> `story_beats.json`
-> `scene_plan.json` (enhanced but backward-compatible)
-> existing downstream pipeline continues unchanged

Artifacts đặt cùng run directory:
- `.../video_input.json`
- `.../claim_units.json`
- `.../story_beats.json`
- `.../scene_plan.json`

Không tạo cây `data/planning/` mới.

---

## 6. Proposed files

Tạo module mới, không đụng numbering pipeline chính:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/claim_units.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/story_beats.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/editorial_scene_plan.py`

Patch entrypoint hiện có:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/02_build_scene_plan.py`

Optional validator module:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/validate_scene_plan.py`

---

## 7. Artifact 1: claim_units.json

Purpose:
- bóc tách fact/claim từ `video_input.json`
- giữ factual accuracy khi rewrite mạnh `spokenText`

Suggested schema:

```json
{
  "version": 1,
  "source": "video_input.json",
  "claims": [
    {
      "claimId": "claim_001",
      "claimText": "Luật sư hỏi Musk liệu AI có cần được dạy giá trị tốt đẹp không.",
      "sourceSegmentIndexes": [1],
      "confidence": "high",
      "tags": ["court", "ai_safety", "question"]
    }
  ]
}
```

Rules:
- mỗi run nên có khoảng 5–12 claims
- mỗi claim là 1 fact hoặc implication có thể map sang 1 beat
- không cần NLP quá nặng ở MVP; heuristic + light LLM/rule-based là đủ

---

## 8. Artifact 2: story_beats.json

Purpose:
- tách editorial logic khỏi runtime contract
- quyết định micro-scene pacing trước khi build `scene_plan.json`

Suggested schema:

```json
{
  "version": 1,
  "source": {
    "videoInput": "video_input.json",
    "claimUnits": "claim_units.json"
  },
  "target": {
    "targetDurationMs": 35000,
    "targetSceneCount": 9,
    "platform": "tiktok_youtube_shorts"
  },
  "beats": [
    {
      "beatId": "beat_001",
      "beatIndex": 1,
      "beatType": "hook",
      "claimIds": ["claim_001"],
      "retentionGoal": "stop_scroll",
      "emotionTarget": "shock_curiosity",
      "spokenIntent": "mở bằng tension trực diện",
      "screenIntent": "headline ngắn mạnh",
      "targetDurationMs": 3500
    }
  ]
}
```

MVP beat types:
- `hook`
- `setup`
- `escalation`
- `evidence`
- `contradiction`
- `twist`
- `implication`
- `payoff`
- `ending`

Target rules:
- target total duration: 30s–45s
- target scene count: 8–10
- hook dưới 5s
- phần lớn scenes: 3s–6s
- max 8s nếu không có lý do đặc biệt

---

## 9. Artifact 3: scene_plan.json enhanced

Purpose:
- vẫn là contract cuối cho TTS/caption/audio/visual downstream
- nhưng được build từ story beats chứ không còn map trực tiếp từ narration segments

Important:
- không đổi tên file cuối
- không ép downstream đọc `scene_plan_v2.json`

Required legacy-compatible fields per scene:
- `sceneId`
- `sceneIndex`
- `sceneType`
- `purpose`
- `contentSummary`
- `spokenText`
- `screenText`
- `duration`
- `tts`
- `captionPlan`
- `visualPlan`
- `audioPolicy`

Allowed new fields for MVP:
- `retentionRole`
- `retentionGoal`
- `emotionTarget`
- `visualBeatEveryMs`
- `patternInterrupt`
- `energyCurve`
- `headlineStrength`
- `CTAOpportunity`
- `factSource`

Suggested scene example:

```json
{
  "sceneId": "scene_001",
  "sceneIndex": 1,
  "sceneType": "hook",
  "purpose": "hook scene for AI news short video",
  "contentSummary": "Mở bằng việc Musk bị hỏi điểm khó nhất.",
  "spokenText": "Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.",
  "screenText": "MUSK BỊ HỎI GẮT",
  "duration": {
    "estimatedDurationMs": 3500,
    "actualVoiceDurationMs": null,
    "pauseAfterMs": 120
  },
  "tts": {
    "voiceStyle": "urgent_clean",
    "speed": 1.08,
    "emotion": "intense_curiosity",
    "energy": "high",
    "voice": "Vietnamese_kindhearted_girl",
    "languageBoost": "vi",
    "voiceFile": null
  },
  "captionPlan": {
    "mode": "phrase_highlight",
    "display": "phrase",
    "maxLines": 2,
    "maxWordsPerLine": 6,
    "position": "bottom_center",
    "style": "bold_white_with_shadow",
    "highlightMode": "current_phrase"
  },
  "visualPlan": {
    "role": "headline_hook",
    "type": "headline_card",
    "sourceMode": "graphic_background",
    "importance": "high"
  },
  "audioPolicy": {
    "selectorSceneType": "daily_ai_news",
    "targetMoods": ["tense", "modern"],
    "needHighlightSfx": true,
    "allowAmbience": false
  },
  "retentionRole": "scroll_stop",
  "retentionGoal": "stop_scroll_and_open_loop",
  "emotionTarget": "shock_curiosity",
  "visualBeatEveryMs": 1600,
  "patternInterrupt": "hard_cut_zoom_text",
  "energyCurve": "high",
  "headlineStrength": 9,
  "CTAOpportunity": "none",
  "factSource": {
    "claimIds": ["claim_001"],
    "confidence": "high"
  }
}
```

---

## 10. Strict MVP rules for content generation

### spokenText rules
- phải nghe như spoken Vietnamese, không như article prose
- 1 scene = 1 ý chính
- ưu tiên 1–2 câu ngắn
- tránh mở bài kiểu báo chí: “Trong phiên tòa đang diễn ra...”
- ưu tiên tension / curiosity / contradiction / payoff

### screenText rules
- không phải transcript truncation
- headline ngắn, punchy
- tối đa 2 lines
- tối đa 5–6 words mỗi line
- ưu tiên 2–5 từ mạnh

### duration rules
- hook <= 5000ms
- typical scene: 3000–6000ms
- hard max: 8000ms nếu không có justification
- pause thường: 80–220ms
- payoff pause: 250–320ms

### caption compatibility rules
- giữ `phrase_highlight`
- `maxLines = 2`
- `maxWordsPerLine = 6`
- không chuyển sang word-by-word ở giai đoạn này

### visual compatibility rules
Vì `scripts/05_build_visual_manifest.py` hiện chỉ map một số type đơn giản, MVP chỉ được emit các `visualPlan.type` sau:
- `text_plus_background`
- `headline_card`
- `text_panel`
- `highlight_card`
- `summary_card`
- `cta_card`

Không emit các loại mới mà downstream chưa hiểu.

---

## 11. Implementation phases

### Phase S1 - Extract claim units
Input:
- `.../video_input.json`

Output:
- `.../claim_units.json`

Task:
- đọc title, summary, narration segments
- tách 5–12 claims có thể trace lại source segment

### Phase S2 - Build story beats
Input:
- `.../video_input.json`
- `.../claim_units.json`

Output:
- `.../story_beats.json`

Task:
- chọn target scene count 8–10
- dựng story arc theo hook -> setup -> escalation -> evidence -> twist -> payoff -> ending
- gán targetDurationMs cho từng beat

### Phase S3 - Build enhanced scene_plan.json
Input:
- `.../video_input.json`
- `.../claim_units.json`
- `.../story_beats.json`

Output:
- `.../scene_plan.json`

Task:
- viết lại `spokenText`
- viết `screenText` dạng headline
- giữ đủ field cũ cho downstream
- thêm metadata retention/editorial

### Phase S4 - Validate
Check:
- scene count 8–10
- scene đầu <= 5000ms
- không scene nào > 8000ms
- mọi scene có `spokenText`, `screenText`, `factSource`
- `captionPlan.maxLines == 2`
- `captionPlan.maxWordsPerLine == 6`
- `visualPlan.type` nằm trong whitelist hiện tại
- `audioPolicy` có đủ field cho `scripts/06_select_audio_assets.py`

### Phase S5 - Run downstream verification
Chạy lại:
- `python3 scripts/03_generate_tts.py --date <date> --voice Vietnamese_kindhearted_girl`
- `python3 scripts/04_build_caption_timeline.py --date <date>`
- `python3 scripts/05_build_visual_manifest.py --date <date>`
- `python3 scripts/06_select_audio_assets.py --date <date>`
- `python3 scripts/07_build_master_timeline.py --date <date>`

Mục tiêu:
- chứng minh `scene_plan.json` mới không làm vỡ pipeline

---

## 12. Acceptance criteria

Scene Planner MVP được coi là đạt khi:
- `scene_plan.json` không còn map 1:1 từ narration segments
- video AI news sample ra 8–10 micro-scenes
- hook dưới 5 giây
- `screenText` là headline, không phải cắt từ transcript
- `spokenText` nghe tự nhiên hơn rõ rệt
- downstream TTS/caption/visual/audio/timeline vẫn chạy được không sửa lớn

---

## 13. Recommended rollout

Rollout an toàn:
1. Implement logic mới sau feature flag trong `scripts/02_build_scene_plan.py`
2. Cho phép `--planner heuristic_editorial` hoặc `--planner mmx_editorial`
3. Giữ `--planner heuristic` cũ làm fallback
4. So sánh output trên 1 run mẫu trước khi thay default

Suggested new planner modes:
- `heuristic` = behavior cũ
- `heuristic_editorial` = MVP mới, rule-based
- `mmx_editorial` = cùng schema nhưng dùng MMX/LLM để viết tốt hơn

---

## 14. Final recommendation

Nếu chỉ được làm một thứ để tăng chất lượng short-form ngay bây giờ:
- làm Scene Planner MVP trước

Đây là layer có ROI cao nhất vì nó sửa trực tiếp:
- pacing
- hook
- spokenText
- screenText
- retention logic
mà không cần đập lại renderer.
