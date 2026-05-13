# Visual Decision Layer MVP Plan

> Mục tiêu: thêm một lớp quyết định visual hữu ích cho short-form video nhưng vẫn tương thích renderer và manifest hiện tại.

## 1. Goal

Build một Visual Decision MVP theo hướng metadata-first:
- input là `scene_plan.json` enhanced
- output thêm `visual_decision_plan.json`
- sau đó compile về `visual_manifest.json` mà pipeline hiện tại vẫn dùng được
- chưa xây full asset generation system

Canonical project root:
- `/home/atom/Project/Final-AI-Video-WorkFlow`

Canonical run path:
- `/home/atom/Project/Final-AI-Video-WorkFlow/output/pipeline/daily-ai-news/<date>/<runStem>/`

---

## 2. Why this MVP exists

Hiện tại visual layer trong repo còn rất mỏng:
- `scripts/05_build_visual_manifest.py` chỉ map `scene['visualPlan']['type']` sang vài component đơn giản
- `tools/remotion/src/compositions/DailyAiNews.tsx` hiện chủ yếu render audio + text card, chưa phải asset-rich scene renderer

Vì vậy nếu nhảy thẳng sang system lớn kiểu:
- generated image
- stock video
- screenshot
- quote card
- data card
- render timeline mới
thì sẽ vượt khả năng hiện tại của repo.

MVP này nhằm:
- nâng chất lượng visual decision trước
- chưa cần asset orchestration đầy đủ
- vẫn cho renderer hiện tại chạy được

---

## 3. Non-goals

MVP này không làm:
- không generate image thật
- không download stock video
- không chụp screenshot tự động
- không tạo full `asset_plan.json`
- không redesign renderer toàn phần
- không bắt Remotion composition hiện tại support full asset stack ngay

---

## 4. Compatibility rule

Rule quan trọng nhất:
- downstream hiện tại vẫn dùng được `visual_manifest.json`

Các file hiện liên quan:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/05_build_visual_manifest.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/07_build_master_timeline.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/tools/remotion/src/compositions/DailyAiNews.tsx`

Cho nên MVP phải theo hướng:
- `scene_plan.json`
  -> `visual_decision_plan.json`
  -> `visual_manifest.json` compatible

Không thay renderer contract lớn ở giai đoạn này.

---

## 5. MVP architecture

New flow:

`scene_plan.json`
-> `visual_decision_plan.json`
-> `visual_manifest.json`
-> existing `master_timeline.json`
-> existing renderer

Artifacts đặt cùng run directory:
- `.../scene_plan.json`
- `.../visual_decision_plan.json`
- `.../visual_manifest.json`

---

## 6. Proposed files

Tạo file mới:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/build_visual_decision_plan.py`

Patch nhẹ file hiện có:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/05_build_visual_manifest.py`

Optional shared module:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/visual_decision/rules.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/visual_decision/mapping.py`

---

## 7. Artifact 1: visual_decision_plan.json

Purpose:
- ra quyết định visual cho từng scene
- nhưng chỉ ở mức metadata/hints
- chưa yêu cầu asset thật

Suggested schema:

```json
{
  "version": 1,
  "inputRef": "scene_plan.json",
  "scenes": [
    {
      "sceneId": "scene_001",
      "primaryVisualType": "kinetic_text",
      "fallbackVisualType": "headline_card",
      "sourceStrategy": "text_only",
      "visualRole": "stop_scroll",
      "priority": "high",
      "reason": "Hook needs immediate text-led impact.",
      "textAnimation": {
        "style": "hard_cut_zoom",
        "position": "center",
        "emphasisWords": ["MUSK", "HỎI GẮT"]
      },
      "motionPlan": {
        "animationPreset": "impact_pulse",
        "beatPointsMs": [0, 1400, 2800]
      },
      "rendererHints": {
        "backgroundStyle": "gradient_blue_purple",
        "component": "HeadlineCard"
      }
    }
  ]
}
```

---

## 8. Allowed visual types in MVP

Để không làm vỡ pipeline, MVP chỉ nên output primary types có thể map xuống renderer hiện tại:
- `kinetic_text`
- `headline_card`
- `text_panel`
- `highlight_card`
- `summary_card`
- `cta_card`

Có thể reserve cho tương lai nhưng chưa nên emit mặc định:
- `generated_image`
- `stock_video`
- `article_screenshot`
- `quote_card`
- `data_card`
- `motion_graphic`

Lý do:
- `scripts/05_build_visual_manifest.py` hiện chưa có asset resolver thật
- `DailyAiNews.tsx` hiện chưa có scene asset rendering đúng nghĩa

---

## 9. Mapping to visual_manifest.json

MVP phải compile decision xuống format mà renderer hiện tại tiêu hóa được.

Suggested mapping:
- `kinetic_text` -> `HeadlineCard`
- `headline_card` -> `HeadlineCard`
- `text_panel` -> `TextPanel`
- `highlight_card` -> `HighlightCard`
- `summary_card` -> `SummaryCard`
- `cta_card` -> `CtaCard`

Suggested output shape for `visual_manifest.json`:

```json
{
  "version": 1,
  "scenes": [
    {
      "sceneId": "scene_001",
      "sceneDurationMs": 3500,
      "visual": {
        "component": "HeadlineCard",
        "backgroundStyle": "gradient_blue_purple",
        "animationPreset": "impact_pulse",
        "headlineText": "MUSK BỊ HỎI GẮT",
        "bodyText": "Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.",
        "visualRole": "headline_hook",
        "importance": "high",
        "beatPointsMs": [0, 1400, 2800],
        "textAnimationStyle": "hard_cut_zoom"
      }
    }
  ]
}
```

Ngay cả khi renderer hiện tại chưa dùng hết field mới như `beatPointsMs`, việc thêm metadata này vẫn hữu ích cho phase sau.

---

## 10. Rule-based MVP decision logic

### hook
- `primaryVisualType = kinetic_text`
- `fallbackVisualType = headline_card`
- `animationPreset = impact_pulse`
- `priority = high`
- `beatPointsMs` khoảng 0 / 40% / 80% duration

### setup
- `primaryVisualType = headline_card`
- `fallbackVisualType = text_panel`
- `animationPreset = fade_up`
- mục tiêu: hiểu bối cảnh nhanh

### escalation
- `primaryVisualType = headline_card` hoặc `highlight_card`
- `fallbackVisualType = text_panel`
- `animationPreset = push_in`

### evidence
- `primaryVisualType = text_panel`
- `fallbackVisualType = headline_card`
- `animationPreset = steady_focus`
- chưa dùng screenshot thật ở MVP

### contradiction / twist
- `primaryVisualType = highlight_card`
- `fallbackVisualType = headline_card`
- `animationPreset = punch_in`

### payoff
- `primaryVisualType = highlight_card`
- `fallbackVisualType = summary_card`
- `animationPreset = impact_hold`

### ending
- `primaryVisualType = summary_card` hoặc `cta_card`
- `fallbackVisualType = headline_card`
- `animationPreset = slow_hold`

---

## 11. Renderer-aware constraints

Vì `tools/remotion/src/compositions/DailyAiNews.tsx` hiện tại chủ yếu là text-first composition, MVP visual decisions phải tôn trọng sự thật này:
- scene visual hiện vẫn text-led
- background vẫn chủ yếu style/gradient-driven
- chưa có rich asset composition

Nghĩa là Visual Decision MVP nên tối ưu cho:
- headline hierarchy
- animation preset
- beat metadata
- scene emphasis

Không nên giả định renderer đã support:
- video layers phức tạp
- screenshot crop pipeline
- asset fallback runtime

---

## 12. Implementation phases

### Phase V1 - Build visual_decision_plan.json
Input:
- `.../scene_plan.json`

Output:
- `.../visual_decision_plan.json`

Task:
- đọc scene metadata (`sceneType`, `retentionGoal`, `emotionTarget`, `screenText`, `visualBeatEveryMs`)
- chọn `primaryVisualType`
- chọn `fallbackVisualType`
- gán `textAnimation.style`
- gán `motionPlan.beatPointsMs`
- gán `rendererHints`

### Phase V2 - Compile to visual_manifest.json
Patch:
- `scripts/05_build_visual_manifest.py`

Behavior:
- nếu `visual_decision_plan.json` tồn tại thì ưu tiên dùng
- nếu không có thì fallback logic cũ

Output:
- `.../visual_manifest.json`

### Phase V3 - Downstream verification
Chạy lại:
- `python3 scripts/05_build_visual_manifest.py --date <date>`
- `python3 scripts/07_build_master_timeline.py --date <date>`
- `cd /home/atom/Project/Final-AI-Video-WorkFlow/tools/remotion && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`

Mục tiêu:
- visual metadata mới không làm vỡ timeline/render path hiện tại

---

## 13. Acceptance criteria

Visual Decision MVP được coi là đạt khi:
- mỗi scene có một visual decision rõ hơn `visualPlan` hiện tại
- `visual_decision_plan.json` sinh ra ổn định từ `scene_plan.json`
- `visual_manifest.json` vẫn build được cho toàn bộ scenes
- `master_timeline.json` vẫn build được
- renderer hiện tại vẫn type-check và render path không vỡ
- hook/twist/payoff scenes có visual emphasis rõ hơn về mặt metadata

---

## 14. Recommended rollout

Rollout an toàn:
1. giữ nguyên `scene_plan.json` contract
2. thêm `visual_decision_plan.json` như layer mới
3. patch `scripts/05_build_visual_manifest.py` theo kiểu optional enhancement
4. fallback về logic cũ nếu decision file thiếu hoặc invalid

Suggested behavior:
- old mode: chỉ dùng `scene['visualPlan']`
- new MVP mode: ưu tiên `visual_decision_plan.json`, sau đó compile về visual manifest cũ-compatible

---

## 15. Final recommendation

Visual Decision MVP nên được triển khai sau Scene Planner MVP.

Thứ tự đúng:
1. sửa narrative packaging trước
2. rồi mới thêm visual decision metadata

Lý do:
- nếu scene pacing còn dở, visual layer tốt cũng chỉ cứu được một phần
- khi scene đã đúng nhịp, visual metadata mới thực sự có giá trị trong renderer và asset phase sau này
