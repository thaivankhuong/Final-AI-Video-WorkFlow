# Plan: Visual Decision Layer cho Workflow Làm Video Tự Động

## 1. Mục tiêu

Xây dựng **Visual Decision Layer** để hệ thống tự quyết định mỗi scene nên hiển thị gì:

- Text animation
- AI generated image
- Stock video / B-roll
- Article screenshot
- Logo card
- Quote card
- Data card
- Motion graphic
- Face reaction / silhouette

Mục tiêu chính là tách rõ:

```txt
Scene Planner quyết định nói gì.
Visual Decision Layer quyết định nhìn thấy gì.
Asset Generator tạo / tìm asset.
Renderer dựng video.
```

---

## 2. Vấn đề hiện tại

Hiện tại workflow đang có các vấn đề:

1. `scene_plan.json` chủ yếu được sinh từ narration segment.
2. `visualPlan` còn quá abstract.
3. Renderer không biết scene nào cần image, video, screenshot hay text animation.
4. Nếu để mmx-cli hoặc renderer tự quyết, workflow sẽ rối và khó kiểm soát.
5. Nếu scene nào cũng generate image, video sẽ đẹp nhưng dễ bị giả, tốn tiền và thiếu nhịp edit.

---

## 3. Kiến trúc đề xuất

Pipeline mới:

```txt
video_input.json
  -> claim_units.json
  -> story_beats.json
  -> scene_plan_v2.json
  -> visual_decision_plan.json
  -> asset_plan.json
  -> tts_plan.json
  -> render_timeline.json
  -> final_video.mp4
```

Trong đó:

```txt
claim_units.json
  = bóc tách các fact/claim từ bài gốc để giữ factual accuracy

story_beats.json
  = chia nội dung thành các beat giữ retention

scene_plan_v2.json
  = quyết định spokenText, screenText, sceneType, duration, caption, TTS

visual_decision_plan.json
  = quyết định scene này cần visual gì

asset_plan.json
  = biến quyết định visual thành task cụ thể: generate image, lấy video, screenshot, tạo logo card...

render_timeline.json
  = timeline cuối cùng để renderer dựng video
```

---

## 4. Vai trò của Visual Decision Layer

Visual Decision Layer không làm những việc sau:

- Không render video
- Không gọi TTS
- Không trực tiếp generate image
- Không tự tải stock video
- Không tự dựng caption

Visual Decision Layer chỉ làm một việc:

```txt
Ra quyết định hình ảnh cho từng scene.
```

Nó trả lời các câu hỏi:

```txt
Scene này nên dùng gì làm visual chính?
Có cần generate image không?
Có cần stock video không?
Có cần screenshot không?
Có cần text animation không?
Có cần logo card không?
Có cần quote card hoặc data card không?
Nếu asset chính fail thì fallback sang gì?
```

---

## 5. Input của Visual Decision Layer

Input chính:

```txt
scene_plan_v2.json
```

Mỗi scene trong `scene_plan_v2.json` nên có sẵn:

```json
{
  "sceneId": "scene_001",
  "sceneType": "hook",
  "retentionRole": "scroll_stop",
  "spokenText": "Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.",
  "screenText": "MUSK BỊ HỎI GẮT",
  "retentionGoal": "stop_scroll_and_open_loop",
  "emotionTarget": "shock_curiosity",
  "patternInterrupt": "hard_cut_zoom_text",
  "factSource": {
    "articleClaimIds": ["claim_01"]
  }
}
```

---

## 6. Output của Visual Decision Layer

Output:

```txt
visual_decision_plan.json
```

Schema đề xuất:

```json
{
  "version": 1,
  "generatedAt": "ISO_DATETIME",
  "inputRef": "scene_plan_v2.json",
  "decisions": [
    {
      "sceneId": "scene_001",
      "sceneType": "hook",
      "retentionRole": "scroll_stop",

      "primaryVisualType": "kinetic_text",
      "secondaryVisualType": "generated_image",
      "sourceStrategy": "hybrid",

      "visualRole": "stop_scroll",
      "reason": "The hook needs immediate visual impact and tension.",

      "assetNeeds": {
        "needsGeneratedImage": true,
        "needsStockVideo": false,
        "needsScreenshot": false,
        "needsLogo": false,
        "needsTextAnimation": true,
        "needsMotionGraphic": false,
        "needsQuoteCard": false,
        "needsDataCard": false
      },

      "generatedImagePrompt": {
        "enabled": true,
        "prompt": "A dramatic vertical AI news visual, courtroom tension, abstract silhouette of a tech billionaire, OpenAI and xAI inspired atmosphere, cinematic lighting, dark blue background, high contrast, 9:16",
        "style": "cinematic_ai_news",
        "aspectRatio": "9:16",
        "count": 1
      },

      "stockSearch": {
        "enabled": false,
        "query": null,
        "preferredDurationMs": null
      },

      "screenshot": {
        "enabled": false,
        "sourceUrl": null,
        "cropTarget": null
      },

      "textAnimation": {
        "enabled": true,
        "style": "hard_cut_zoom",
        "text": "MUSK BỊ HỎI GẮT",
        "maxLines": 2,
        "position": "center",
        "emphasisWords": ["MUSK", "HỎI GẮT"]
      },

      "motionPlan": {
        "cameraMotion": "fast_zoom_in",
        "transitionIn": "hard_cut",
        "transitionOut": "whip_cut",
        "beatPointsMs": [0, 1400, 2800]
      },

      "fallback": {
        "fallbackVisualType": "headline_card",
        "fallbackReason": "Use text-only card if generated image fails."
      },

      "priority": "high"
    }
  ]
}
```

---

## 7. Visual Types cần hỗ trợ

### 7.1 kinetic_text

Dùng cho:

- Hook
- Twist
- Payoff
- Strong statement
- Pattern interrupt

Ví dụ:

```txt
MUSK BỊ HỎI GẮT
BẪY NẰM Ở ĐÂY
XAI THÌ SAO?
NÓI KHÁC, LÀM KHÁC?
```

---

### 7.2 generated_image

Dùng cho:

- Scene cần cảm xúc mạnh
- Scene cần visual metaphor
- Scene không có asset thật phù hợp
- Scene hook hoặc implication

Không nên dùng cho:

- Claim cần độ tin cậy cao
- Dữ kiện pháp lý
- Số liệu
- Bằng chứng bài báo

---

### 7.3 stock_video

Dùng cho:

- B-roll chung
- Thành phố, văn phòng, công nghệ, server, AI lab
- Scene chuyển ý nhẹ
- Background động để tránh static frame

---

### 7.4 article_screenshot

Dùng cho:

- Bài báo gốc
- Tweet / post
- Nguồn tin
- Bằng chứng cần trust

---

### 7.5 logo_card

Dùng cho:

- OpenAI
- xAI
- Google
- Meta
- Anthropic
- Nvidia
- Apple
- Microsoft

---

### 7.6 quote_card

Dùng cho:

- Câu hỏi trong tòa
- Trích dẫn ngắn
- Claim nổi bật
- Statement đáng chú ý

---

### 7.7 data_card

Dùng cho:

- Luật
- Số liệu
- Mốc thời gian
- Timeline
- So sánh

---

### 7.8 motion_graphic

Dùng cho:

- Giải thích khái niệm khó
- AI safety
- Algorithmic bias
- Training data
- Model alignment

---

## 8. Rule quyết định visual theo sceneType

### hook

```txt
primaryVisualType:
  - kinetic_text
  - generated_image
  - face_reaction

Nên có:
  - text animation mạnh
  - zoom nhanh
  - impact sfx

Không nên:
  - screenshot nhiều chữ
  - b-roll quá generic
```

---

### setup

```txt
primaryVisualType:
  - logo_card
  - article_screenshot
  - stock_video

Nên có:
  - visual giúp người xem hiểu bối cảnh nhanh
```

---

### escalation

```txt
primaryVisualType:
  - kinetic_text
  - split_screen
  - logo_card
  - generated_image

Nên có:
  - tăng tension
  - đổi nhịp visual
```

---

### evidence

```txt
primaryVisualType:
  - quote_card
  - article_screenshot
  - data_card

Không nên:
  - generated_image làm visual chính

Lý do:
  - evidence cần trust, không cần quá cinematic
```

---

### twist

```txt
primaryVisualType:
  - kinetic_text
  - logo_card
  - split_screen

Nên có:
  - hard cut
  - zoom text
  - sound hit
```

---

### implication

```txt
primaryVisualType:
  - motion_graphic
  - generated_image
  - data_card

Nên có:
  - visual metaphor
  - giải thích ngắn
```

---

### payoff

```txt
primaryVisualType:
  - kinetic_text
  - headline_card
  - generated_image

Nên có:
  - câu kết mạnh
  - animation dứt khoát
  - pause ngắn để tạo impact
```

---

### soft_cta

```txt
primaryVisualType:
  - clean_text_card
  - logo_card

Nên có:
  - nhẹ
  - không phá trải nghiệm
```

---

## 9. Rule chống lạm dụng AI Image

Không nên scene nào cũng gọi mmx image.

Rule thực tế:

```txt
Hook / implication / metaphor
  -> có thể dùng generated_image

Evidence / law / number / source
  -> dùng screenshot, quote_card, data_card

Twist / payoff
  -> kinetic_text thường mạnh hơn image

Setup
  -> logo_card hoặc article screenshot

Transition
  -> stock video hoặc text animation nhẹ
```

Tỷ lệ khuyến nghị cho video AI news 30-45s:

```txt
generated_image: 20-35%
kinetic_text: 30-45%
screenshot / quote / data card: 15-30%
stock video / b-roll: 10-25%
```

---

## 10. Ví dụ Visual Decision cho bài Musk / OpenAI

### scene_001 - Hook

```json
{
  "sceneId": "scene_001",
  "sceneType": "hook",
  "spokenText": "Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.",
  "screenText": "MUSK BỊ HỎI GẮT",
  "primaryVisualType": "kinetic_text",
  "secondaryVisualType": "generated_image",
  "assetNeeds": {
    "needsGeneratedImage": true,
    "needsTextAnimation": true,
    "needsScreenshot": false,
    "needsStockVideo": false
  },
  "generatedImagePrompt": {
    "enabled": true,
    "prompt": "Dramatic AI courtroom news visual, tech billionaire silhouette, OpenAI vs xAI atmosphere, cinematic lighting, vertical 9:16"
  },
  "textAnimation": {
    "enabled": true,
    "style": "hard_cut_zoom",
    "text": "MUSK BỊ HỎI GẮT"
  },
  "fallback": {
    "fallbackVisualType": "headline_card"
  }
}
```

---

### scene_005 - Twist

```json
{
  "sceneId": "scene_005",
  "sceneType": "twist",
  "spokenText": "Nhưng bẫy nằm ở câu tiếp theo.",
  "screenText": "BẪY NẰM Ở ĐÂY",
  "primaryVisualType": "kinetic_text",
  "secondaryVisualType": null,
  "assetNeeds": {
    "needsGeneratedImage": false,
    "needsTextAnimation": true,
    "needsScreenshot": false,
    "needsStockVideo": false
  },
  "textAnimation": {
    "enabled": true,
    "style": "impact_word_reveal",
    "text": "BẪY NẰM Ở ĐÂY"
  },
  "fallback": {
    "fallbackVisualType": "headline_card"
  }
}
```

---

### scene_007 - Evidence

```json
{
  "sceneId": "scene_007",
  "sceneType": "evidence",
  "spokenText": "Savitt còn nhắc tới luật chống phân biệt đối xử bằng thuật toán ở Colorado.",
  "screenText": "COLORADO CŨNG BỊ NHẮC",
  "primaryVisualType": "data_card",
  "secondaryVisualType": "article_screenshot",
  "assetNeeds": {
    "needsGeneratedImage": false,
    "needsTextAnimation": true,
    "needsScreenshot": true,
    "needsStockVideo": false,
    "needsDataCard": true
  },
  "screenshot": {
    "enabled": true,
    "sourceUrl": null,
    "cropTarget": "related paragraph or source section"
  },
  "fallback": {
    "fallbackVisualType": "quote_card"
  }
}
```

---

### scene_008 - xAI Twist

```json
{
  "sceneId": "scene_008",
  "sceneType": "twist",
  "spokenText": "Và rồi ông ấy hỏi ngược: tiêu chuẩn đó có áp dụng cho xAI không?",
  "screenText": "XAI THÌ SAO?",
  "primaryVisualType": "kinetic_text",
  "secondaryVisualType": "logo_card",
  "assetNeeds": {
    "needsGeneratedImage": false,
    "needsTextAnimation": true,
    "needsLogo": true,
    "needsScreenshot": false
  },
  "textAnimation": {
    "enabled": true,
    "style": "question_pop",
    "text": "XAI THÌ SAO?"
  },
  "fallback": {
    "fallbackVisualType": "headline_card"
  }
}
```

---

## 11. Asset Plan sinh ra từ Visual Decision

Sau khi có `visual_decision_plan.json`, hệ thống sinh tiếp:

```txt
asset_plan.json
```

Ví dụ:

```json
{
  "version": 1,
  "inputRef": "visual_decision_plan.json",
  "assets": [
    {
      "assetId": "asset_scene_001_img_001",
      "sceneId": "scene_001",
      "assetType": "generated_image",
      "provider": "mmx",
      "prompt": "Dramatic AI courtroom news visual...",
      "outputPath": "assets/generated/scene_001_img_001.png",
      "status": "pending"
    },
    {
      "assetId": "asset_scene_001_text_001",
      "sceneId": "scene_001",
      "assetType": "text_animation_config",
      "provider": "renderer",
      "outputPath": "assets/config/scene_001_text_animation.json",
      "status": "pending"
    }
  ]
}
```

---

## 12. Implementation Plan

### Phase 1 - Schema

Tạo schema cho:

```txt
visual_decision_plan.json
asset_plan.json
```

Việc cần làm:

1. Tạo file schema hoặc TypeScript/Python model.
2. Định nghĩa enum cho visual types.
3. Định nghĩa enum cho source strategy.
4. Định nghĩa fallback rules.
5. Validate output JSON.

---

### Phase 2 - Rule-based Visual Decision Layer

Tạo script:

```txt
scripts/03_build_visual_decision_plan.py
```

Input:

```txt
data/scene_plan_v2.json
```

Output:

```txt
data/visual_decision_plan.json
```

Logic ban đầu dùng rule-based:

```txt
sceneType = hook
  -> kinetic_text + optional generated_image

sceneType = evidence
  -> quote_card / data_card / screenshot

sceneType = twist
  -> kinetic_text / logo_card

sceneType = implication
  -> motion_graphic / generated_image

sceneType = payoff
  -> kinetic_text / headline_card
```

---

### Phase 3 - Asset Planner

Tạo script:

```txt
scripts/04_build_asset_plan.py
```

Input:

```txt
visual_decision_plan.json
```

Output:

```txt
asset_plan.json
```

Nhiệm vụ:

1. Nếu `needsGeneratedImage = true`, tạo image generation task.
2. Nếu `needsStockVideo = true`, tạo stock search/download task.
3. Nếu `needsScreenshot = true`, tạo screenshot task.
4. Nếu `needsTextAnimation = true`, tạo text animation config task.
5. Nếu `needsLogo = true`, tạo logo card task.
6. Nếu asset fail, dùng fallback.

---

### Phase 4 - Integrate mmx image

Chỉ gọi mmx image khi:

```txt
generatedImagePrompt.enabled = true
```

Không gọi mmx image nếu:

```txt
primaryVisualType = evidence
primaryVisualType = data_card
primaryVisualType = quote_card
needsGeneratedImage = false
```

---

### Phase 5 - Renderer Integration

Renderer không tự quyết định visual.

Renderer chỉ đọc:

```txt
render_timeline.json
```

Hoặc đọc trực tiếp:

```txt
scene_plan_v2.json
visual_decision_plan.json
asset_plan.json
```

Renderer cần biết:

```txt
sceneId
durationMs
spokenText
screenText
captionPlan
visualAssetPath
textAnimationConfig
transitionIn
transitionOut
beatPointsMs
```

---

## 13. Directory Structure đề xuất

```txt
data/
  input/
    video_input.json

  planning/
    claim_units.json
    story_beats.json
    scene_plan_v2.json
    visual_decision_plan.json
    asset_plan.json
    tts_plan.json
    render_timeline.json

assets/
  generated/
    scene_001_img_001.png

  stock/
    scene_003_broll_001.mp4

  screenshots/
    scene_007_source_001.png

  logos/
    openai.png
    xai.png

  cards/
    scene_007_data_card.png

  configs/
    scene_001_text_animation.json

scripts/
  01_extract_claim_units.py
  02_build_story_beats.py
  03_build_scene_plan_v2.py
  04_build_visual_decision_plan.py
  05_build_asset_plan.py
  06_generate_assets.py
  07_build_tts_plan.py
  08_build_render_timeline.py
```

---

## 14. Prompt cho Hermes triển khai

```txt
We need to implement the Visual Decision Layer for the auto-video workflow.

Context:
The current scene_plan is moving toward v2 with micro-scenes. However, visualPlan is still too abstract. We need a separate Visual Decision Layer that decides what each scene should visually show.

Goal:
Create visual_decision_plan.json from scene_plan_v2.json.

Responsibilities:
- Decide whether each scene needs generated image, stock video, screenshot, logo card, quote card, data card, motion graphic, or kinetic text.
- Do not generate assets directly.
- Do not render video.
- Only output structured visual decisions.

Input:
data/planning/scene_plan_v2.json

Output:
data/planning/visual_decision_plan.json

Required visual types:
- kinetic_text
- generated_image
- stock_video
- article_screenshot
- logo_card
- quote_card
- data_card
- broll
- face_reaction
- motion_graphic
- headline_card
- clean_text_card

Required schema per scene:
{
  "sceneId": "...",
  "sceneType": "...",
  "retentionRole": "...",
  "primaryVisualType": "...",
  "secondaryVisualType": "...",
  "sourceStrategy": "...",
  "visualRole": "...",
  "reason": "...",
  "assetNeeds": {
    "needsGeneratedImage": true/false,
    "needsStockVideo": true/false,
    "needsScreenshot": true/false,
    "needsLogo": true/false,
    "needsTextAnimation": true/false,
    "needsMotionGraphic": true/false,
    "needsQuoteCard": true/false,
    "needsDataCard": true/false
  },
  "generatedImagePrompt": {
    "enabled": true/false,
    "prompt": "...",
    "style": "...",
    "aspectRatio": "9:16",
    "count": 1
  },
  "stockSearch": {
    "enabled": true/false,
    "query": "...",
    "preferredDurationMs": 4000
  },
  "screenshot": {
    "enabled": true/false,
    "sourceUrl": null,
    "cropTarget": "..."
  },
  "textAnimation": {
    "enabled": true/false,
    "style": "...",
    "text": "...",
    "maxLines": 2,
    "position": "center",
    "emphasisWords": []
  },
  "motionPlan": {
    "cameraMotion": "...",
    "transitionIn": "...",
    "transitionOut": "...",
    "beatPointsMs": []
  },
  "fallback": {
    "fallbackVisualType": "...",
    "fallbackReason": "..."
  },
  "priority": "low/medium/high"
}

Rules:
1. Do not generate image for every scene.
2. Hook usually needs kinetic_text and may need generated_image.
3. Evidence scenes should prefer screenshot, quote_card, or data_card.
4. Twist scenes should prefer kinetic_text.
5. Payoff scenes should prefer headline_card or kinetic_text.
6. If generated image is needed, write a clear 9:16 prompt.
7. If no external asset is needed, use renderer-generated visual types.
8. Always include fallback visual type.

Acceptance criteria:
- Every scene has one clear primaryVisualType.
- Every scene has assetNeeds flags.
- Generated image prompt only exists when enabled = true.
- Evidence scenes do not default to AI image.
- Renderer can understand what visual asset or animation each scene needs.
```

---

## 15. Acceptance Criteria tổng thể

Visual Decision Layer được xem là đạt khi:

```txt
1. Mỗi scene có primaryVisualType rõ ràng.
2. Mỗi scene biết có cần image/video/screenshot/text/logo không.
3. Không scene nào bị bỏ trống visual decision.
4. Không lạm dụng generated_image.
5. Evidence scene ưu tiên trust visual: screenshot, quote_card, data_card.
6. Hook/twist/payoff có text animation mạnh.
7. Có fallback cho mọi scene.
8. Asset Generator có thể đọc output và tạo task cụ thể.
9. Renderer không còn phải tự đoán visual.
10. Output vẫn tương thích với scene_plan_v2 hiện tại.
```

---

## 16. Kết luận

Visual Decision Layer là lớp rất quan trọng trong workflow video tự động.

Không có layer này, hệ thống sẽ chỉ biết:

```txt
Có text để đọc.
Có caption để hiển thị.
Nhưng không biết nên cho người xem nhìn gì.
```

Có layer này, workflow sẽ rõ ràng hơn:

```txt
Scene Planner:
  Nói gì?

Visual Decision Layer:
  Nhìn thấy gì?

Asset Generator:
  Lấy/generate asset nào?

Renderer:
  Dựng như thế nào?
```

Đây là bước cần làm trước khi tự động gọi mmx image/video, vì nếu chưa có Visual Decision Layer thì việc generate asset sẽ bị cảm tính, tốn tiền và khó kiểm soát.
