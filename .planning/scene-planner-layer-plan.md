# Plan: Scene Planner Layer cho Workflow Làm Video Tự Động

## 1. Mục tiêu

Xây dựng **Scene Planner Layer** để chuyển nội dung đầu vào thành các micro-scenes phù hợp với video short-form.

Scene Planner trả lời câu hỏi:

```txt
Video này sẽ kể câu chuyện như thế nào?
Mỗi scene nói gì?
Scene nào là hook, setup, twist, evidence, payoff?
Mỗi scene dài bao lâu?
screenText nên là gì?
spokenText nên nói như thế nào?
```

Scene Planner không quyết định chi tiết asset hình ảnh.  
Phần đó thuộc về **Visual Decision Layer**.

---

## 2. Vấn đề hiện tại

Workflow hiện tại đang có vấn đề:

```txt
video_input.narration.segments
  -> scene_plan.json
```

Tức là:

```txt
1 narration segment = 1 scene
```

Vấn đề của cách này:

1. Scene quá dài.
2. Hook không đủ mạnh.
3. spokenText giống văn viết, không giống lời nói video.
4. screenText bị cắt từ spokenText, không phải headline.
5. Không có retention logic.
6. Không có micro-scene pacing.
7. Không có story beat rõ ràng.

Với short-form video, không nên làm:

```txt
article -> narration segments -> scene_plan
```

Nên làm:

```txt
article -> claim_units -> story_beats -> scene_plan_v2
```

---

## 3. Vị trí của Scene Planner trong pipeline

Pipeline đề xuất:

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
  = giữ factual accuracy

story_beats.json
  = chia câu chuyện theo retention logic

scene_plan_v2.json
  = runtime contract cho TTS, caption, visual decision, renderer
```

Scene Planner bao gồm 2 bước chính:

```txt
1. Story Beat Planner
2. Scene Plan Builder
```

---

## 4. Trách nhiệm của Scene Planner

Scene Planner chịu trách nhiệm:

```txt
1. Chia nội dung thành 9-12 micro-scenes.
2. Viết lại spokenText theo giọng nói tự nhiên.
3. Tạo screenText dạng headline, không phải transcript.
4. Gán sceneType cho từng scene.
5. Gán retentionRole cho từng scene.
6. Ước lượng duration.
7. Gán TTS style cơ bản.
8. Gán captionPlan cơ bản.
9. Gán factSource để giữ đúng facts.
10. Chuẩn bị input sạch cho Visual Decision Layer.
```

Scene Planner không làm:

```txt
1. Không generate image.
2. Không tải stock video.
3. Không chụp screenshot.
4. Không render video.
5. Không quyết định asset file cụ thể.
```

---

## 5. Input của Scene Planner

Input chính:

```txt
video_input.json
claim_units.json
```

Ví dụ `video_input.json`:

```json
{
  "topic": "Musk bị hỏi về AI safety trong vụ kiện OpenAI",
  "language": "vi",
  "targetDurationMs": 40000,
  "sourceArticle": {
    "title": "...",
    "url": "...",
    "summary": "..."
  },
  "narration": {
    "segments": [
      {
        "text": "Trong phiên tòa đang diễn ra giữa Elon Musk và Sam Altman...",
        "estimatedDurationMs": 32000
      }
    ]
  }
}
```

Ví dụ `claim_units.json`:

```json
{
  "version": 1,
  "claims": [
    {
      "claimId": "claim_001",
      "claimText": "Luật sư hỏi Musk liệu AI có cần được dạy các giá trị tốt đẹp không.",
      "sourceText": "...",
      "confidence": "high",
      "tags": ["ai_safety", "court", "question"]
    },
    {
      "claimId": "claim_002",
      "claimText": "Luật sư đặt vấn đề về dữ liệu huấn luyện có nội dung kỳ thị.",
      "sourceText": "...",
      "confidence": "high",
      "tags": ["training_data", "bias", "ai_safety"]
    }
  ]
}
```

---

## 6. Output chính: story_beats.json

Trước khi sinh scene, nên sinh `story_beats.json`.

Lý do:

```txt
story_beats = logic kể chuyện
scene_plan_v2 = contract để chạy pipeline
```

Schema đề xuất:

```json
{
  "version": 1,
  "generatedAt": "ISO_DATETIME",
  "inputRef": "video_input.json",
  "target": {
    "platform": "tiktok_youtube_shorts",
    "language": "vi",
    "targetDurationMs": 40000,
    "targetSceneCount": 10,
    "audience": "ai_news_short_viewers"
  },
  "storyArc": {
    "topic": "Musk bị hỏi về AI safety",
    "coreConflict": "Người nói nhiều về AI safety bị hỏi ngược về chính tiêu chuẩn đó.",
    "mainPayoff": "Nói bảo vệ AI an toàn là một chuyện, chứng minh bằng hành động lại là chuyện khác.",
    "viewerPromise": "Người xem sẽ hiểu vì sao câu hỏi trong tòa làm Musk khó xử."
  },
  "beats": [
    {
      "beatId": "beat_001",
      "beatIndex": 1,
      "beatType": "hook",
      "factClaimIds": ["claim_001"],
      "retentionGoal": "stop_scroll",
      "emotionTarget": "shock_curiosity",
      "spokenIntent": "Mở bằng xung đột trực diện.",
      "screenIntent": "Headline ngắn, mạnh, dễ đọc.",
      "visualIntent": "Cần nhịp mở mạnh, có thể dùng kinetic text.",
      "openLoop": "Musk bị hỏi điểm khó nào?"
    }
  ]
}
```

---

## 7. Output cuối: scene_plan_v2.json

Schema đề xuất:

```json
{
  "version": 2,
  "generatedAt": "ISO_DATETIME",
  "inputRef": {
    "videoInput": "video_input.json",
    "claimUnits": "claim_units.json",
    "storyBeats": "story_beats.json"
  },
  "planner": {
    "type": "viral_editor",
    "strategy": "retention_first_micro_scenes",
    "language": "vi"
  },
  "video": {
    "targetDurationMs": 40000,
    "estimatedDurationMs": 39500,
    "sceneCount": 10,
    "format": "vertical_9_16"
  },
  "storyArc": {
    "topic": "Musk bị hỏi về AI safety",
    "coreConflict": "Musk bị hỏi ngược về tiêu chuẩn AI safety mà ông thường nói tới.",
    "mainPayoff": "Nói về AI an toàn là một chuyện, chứng minh bằng hành động lại là chuyện khác."
  },
  "scenes": [
    {
      "sceneId": "scene_001",
      "sceneIndex": 1,
      "beatId": "beat_001",
      "sceneType": "hook",
      "retentionRole": "scroll_stop",

      "contentSummary": "Mở bằng việc Musk bị hỏi đúng điểm khó về AI safety.",
      "factSource": {
        "articleClaimIds": ["claim_001"],
        "sourceConfidence": "high"
      },

      "spokenText": "Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.",
      "screenText": "MUSK BỊ HỎI GẮT",
      "altHeadlineOptions": [
        "CÂU HỎI KHÓ NHẤT",
        "MUSK BỊ DỒN"
      ],

      "duration": {
        "estimatedDurationMs": 3500,
        "actualVoiceDurationMs": null,
        "pauseAfterMs": 120
      },

      "retentionGoal": "stop_scroll_and_open_loop",
      "emotionTarget": "shock_curiosity",
      "energyCurve": "high",
      "headlineStrength": 9,
      "patternInterrupt": "hard_cut_zoom_text",
      "visualBeatEveryMs": 1600,

      "tts": {
        "voiceStyle": "urgent_clean",
        "speed": 1.08,
        "emotion": "intense_curiosity",
        "energy": "high",
        "languageBoost": "vi",
        "voice": null,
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

      "visualIntent": {
        "role": "headline_hook",
        "suggestedDirection": "tight, urgent, high contrast, fast text impact",
        "beatPointsMs": [0, 1600, 3000]
      },

      "audioPolicy": {
        "selectorSceneType": "daily_ai_news",
        "targetMoods": ["tense", "modern"],
        "needHighlightSfx": true,
        "allowAmbience": false
      }
    }
  ]
}
```

---

## 8. Scene Types nên hỗ trợ

```txt
hook
setup
context
escalation
evidence
contradiction
twist
implication
payoff
soft_cta
```

### hook

Vai trò:

```txt
Dừng người xem trong 1-3 giây đầu.
```

Rule:

```txt
- Không mở bằng bối cảnh dài.
- Phải có tension.
- Dưới 5 giây.
- screenText phải rất mạnh.
```

Ví dụ:

```txt
spokenText: Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.
screenText: MUSK BỊ HỎI GẮT
```

---

### setup

Vai trò:

```txt
Cho người xem hiểu bối cảnh nhanh.
```

Rule:

```txt
- Chỉ 1 ý.
- Không giải thích dài.
- Dẫn sang conflict.
```

Ví dụ:

```txt
spokenText: Trong vụ kiện OpenAI, luật sư đối thủ không đánh thẳng.
screenText: CÚ GÀI TRONG TÒA
```

---

### escalation

Vai trò:

```txt
Tăng căng thẳng.
```

Ví dụ:

```txt
spokenText: Ông ấy hỏi: AI có cần được dạy giá trị tốt không?
screenText: AI CẦN GIÁ TRỊ?
```

---

### evidence

Vai trò:

```txt
Đưa fact để video có độ tin cậy.
```

Rule:

```txt
- Không quá nhiều chữ.
- Có thể cần quote hoặc source.
- screenText nên như headline bằng chứng.
```

Ví dụ:

```txt
spokenText: Savitt còn nhắc tới luật chống phân biệt đối xử bằng thuật toán ở Colorado.
screenText: COLORADO CŨNG BỊ NHẮC
```

---

### twist

Vai trò:

```txt
Đổi hướng nhận thức của người xem.
```

Rule:

```txt
- Câu ngắn.
- Nhịp mạnh.
- Có thể dùng “nhưng”, “vấn đề là”, “cú twist nằm ở đây”.
```

Ví dụ:

```txt
spokenText: Nhưng bẫy nằm ở câu tiếp theo.
screenText: BẪY NẰM Ở ĐÂY
```

---

### implication

Vai trò:

```txt
Nói vì sao chuyện này quan trọng.
```

Ví dụ:

```txt
spokenText: Đây không còn là tranh cãi kỹ thuật nữa.
screenText: KHÔNG CHỈ LÀ KỸ THUẬT
```

---

### payoff

Vai trò:

```txt
Chốt ý mạnh.
```

Ví dụ:

```txt
spokenText: Nói bảo vệ AI là một chuyện. Chứng minh bằng hành động lại là chuyện khác.
screenText: NÓI KHÁC, LÀM KHÁC?
```

---

### soft_cta

Vai trò:

```txt
Kêu gọi nhẹ, không phá trải nghiệm.
```

Ví dụ:

```txt
spokenText: Theo dõi để xem các tin AI quan trọng mỗi ngày.
screenText: THEO DÕI TIN AI MỖI NGÀY
```

---

## 9. Rule chia micro-scenes

Cho video AI news 30-45 giây:

```txt
Target scene count: 9-12 scenes
Preferred scene duration: 3000-5500ms
Hook duration: 2500-4500ms
Max scene duration: 8000ms
Pause after scene: 80-220ms
Payoff pause: 250-350ms
```

Không nên:

```txt
1 scene dài 20-30 giây
scene đầu là bối cảnh dài
screenText là transcript
spokenText là văn viết
```

Nên:

```txt
Mỗi scene = 1 ý
Mỗi 2-4 giây có attention reset
Mỗi scene có tension / fact / implication mới
```

---

## 10. Rule viết spokenText

spokenText cần giống lời nói video, không phải văn báo.

Rule:

```txt
1. Một câu nên khoảng 6-16 từ.
2. Mỗi scene chỉ nên có 1 ý chính.
3. Dùng câu nói tự nhiên.
4. Có nhịp gài tò mò.
5. Tránh câu dài nhiều mệnh đề.
6. Không giải thích quá đủ trong 1 scene.
7. Ưu tiên câu có tension.
```

Nên dùng:

```txt
Nhưng...
Vấn đề là...
Cú twist nằm ở đây.
Chưa hết.
Nghe hợp lý, nhưng...
Điểm đau là...
```

Tránh lạm dụng:

```txt
liên quan đến
đang diễn ra
một chi tiết đáng chú ý
không tấn công trực tiếp mà thận trọng đặt câu hỏi
trong bối cảnh hiện nay
```

---

## 11. Rule viết screenText

screenText không phải transcript.

screenText là:

```txt
poster của scene
headline của scene
visual anchor cho người xem đang mute
```

Rule:

```txt
1. 2-6 từ là đẹp.
2. Tối đa 2 dòng.
3. Đọc trong 0.5 giây phải hiểu.
4. Không cần giống spokenText.
5. Phải có lực.
```

Ví dụ tốt:

```txt
MUSK BỊ HỎI GẮT
CÚ GÀI TRONG TÒA
AI CÓ BỊ LỆCH?
XAI THÌ SAO?
UY TÍN BỊ SOI
NÓI KHÁC, LÀM KHÁC?
```

Ví dụ không tốt:

```txt
Trong phiên tòa đang diễn ra giữa Elon Musk và Sam Altman...
Savitt hỏi Musk rằng liệu việc truyền cho hệ thống AI...
```

---

## 12. Hook Strategy

Hook không được bắt đầu bằng context.

Không nên:

```txt
Trong phiên tòa đang diễn ra giữa Elon Musk và Sam Altman...
```

Nên:

```txt
Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.
```

Công thức hook:

```txt
Nhân vật + conflict + tension
```

Các loại hook:

```txt
Contradiction hook:
Người nói nhiều nhất về AI an toàn vừa bị hỏi ngược lại.

Trap-question hook:
Một câu hỏi trong tòa có thể khiến Musk rất khó trả lời.

Threat-to-status hook:
Uy tín AI safety của Musk vừa bị đẩy vào thế khó.

Reversal hook:
Người cảnh báo AI nguy hiểm giờ bị hỏi về tiêu chuẩn của chính mình.
```

---

## 13. Ví dụ breakdown cho bài Musk / OpenAI

```json
{
  "scenes": [
    {
      "sceneId": "scene_001",
      "sceneType": "hook",
      "spokenText": "Elon Musk vừa bị hỏi đúng điểm khó nhất về AI an toàn.",
      "screenText": "MUSK BỊ HỎI GẮT",
      "estimatedDurationMs": 3500
    },
    {
      "sceneId": "scene_002",
      "sceneType": "setup",
      "spokenText": "Trong vụ kiện OpenAI, luật sư đối thủ không đánh thẳng.",
      "screenText": "CÚ GÀI TRONG TÒA",
      "estimatedDurationMs": 3800
    },
    {
      "sceneId": "scene_003",
      "sceneType": "escalation",
      "spokenText": "Ông ấy hỏi: AI có cần được dạy giá trị tốt không?",
      "screenText": "AI CẦN GIÁ TRỊ?",
      "estimatedDurationMs": 3600
    },
    {
      "sceneId": "scene_004",
      "sceneType": "confirmation",
      "spokenText": "Musk đồng ý ngay. Nghe rất ổn.",
      "screenText": "MUSK NÓI CÓ",
      "estimatedDurationMs": 3000
    },
    {
      "sceneId": "scene_005",
      "sceneType": "twist",
      "spokenText": "Nhưng bẫy nằm ở câu tiếp theo.",
      "screenText": "BẪY NẰM Ở ĐÂY",
      "estimatedDurationMs": 2800
    },
    {
      "sceneId": "scene_006",
      "sceneType": "contradiction",
      "spokenText": "Nếu dữ liệu đầy nội dung kỳ thị, AI có bị lệch không?",
      "screenText": "AI CÓ BỊ LỆCH?",
      "estimatedDurationMs": 4200
    },
    {
      "sceneId": "scene_007",
      "sceneType": "evidence",
      "spokenText": "Savitt còn nhắc tới luật chống phân biệt đối xử bằng thuật toán ở Colorado.",
      "screenText": "COLORADO CŨNG BỊ NHẮC",
      "estimatedDurationMs": 4800
    },
    {
      "sceneId": "scene_008",
      "sceneType": "twist",
      "spokenText": "Và rồi ông ấy hỏi ngược: tiêu chuẩn đó có áp dụng cho xAI không?",
      "screenText": "XAI THÌ SAO?",
      "estimatedDurationMs": 4300
    },
    {
      "sceneId": "scene_009",
      "sceneType": "payoff",
      "spokenText": "Đó mới là cú đau. Vì hình ảnh AI safety của Musk bắt đầu bị soi ngược.",
      "screenText": "UY TÍN BỊ SOI NGƯỢC",
      "estimatedDurationMs": 4600
    },
    {
      "sceneId": "scene_010",
      "sceneType": "ending",
      "spokenText": "Nói bảo vệ AI là một chuyện. Chứng minh bằng hành động lại là chuyện khác.",
      "screenText": "NÓI KHÁC, LÀM KHÁC?",
      "estimatedDurationMs": 4500
    }
  ]
}
```

---

## 14. Implementation Plan

### Phase 1 - Tạo claim_units

Script:

```txt
scripts/01_extract_claim_units.py
```

Input:

```txt
video_input.json
```

Output:

```txt
claim_units.json
```

Mục tiêu:

```txt
Bóc tách fact/claim để Scene Planner rewrite mạnh mà không sai sự thật.
```

---

### Phase 2 - Tạo story_beats

Script:

```txt
scripts/02_build_story_beats.py
```

Input:

```txt
video_input.json
claim_units.json
```

Output:

```txt
story_beats.json
```

Mục tiêu:

```txt
Chia bài thành hook/setup/escalation/evidence/twist/implication/payoff.
```

---

### Phase 3 - Tạo scene_plan_v2

Script:

```txt
scripts/03_build_scene_plan_v2.py
```

Input:

```txt
story_beats.json
claim_units.json
```

Output:

```txt
scene_plan_v2.json
```

Mục tiêu:

```txt
Sinh spokenText, screenText, duration, tts, captionPlan, audioPolicy.
```

---

### Phase 4 - Validate scene_plan_v2

Script:

```txt
scripts/03_validate_scene_plan_v2.py
```

Check:

```txt
1. Có 9-12 scenes.
2. Hook dưới 5000ms.
3. Không scene nào trên 8000ms nếu không có reason.
4. screenText không được quá dài.
5. spokenText không được giống văn báo quá nhiều.
6. Mỗi scene phải có factSource.
7. Mỗi scene phải có sceneType.
8. Mỗi scene phải có retentionGoal.
```

---

### Phase 5 - Chuyển sang Visual Decision Layer

Sau khi có `scene_plan_v2.json`, chuyển tiếp:

```txt
scene_plan_v2.json
  -> visual_decision_plan.json
```

Visual Decision Layer sẽ quyết định:

```txt
Scene này cần image, video, screenshot, text animation hay card?
```

---

## 15. Directory Structure đề xuất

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

scripts/
  01_extract_claim_units.py
  02_build_story_beats.py
  03_build_scene_plan_v2.py
  03_validate_scene_plan_v2.py
  04_build_visual_decision_plan.py
  05_build_asset_plan.py
```

---

## 16. Prompt cho Hermes triển khai Scene Planner

```txt
We need to implement the Scene Planner Layer for the auto-video workflow.

Current problem:
The current scene_plan is generated directly from narration segments, which creates long scenes and weak short-form pacing.

Goal:
Build a Scene Planner Layer that converts video_input.json and claim_units.json into story_beats.json and scene_plan_v2.json.

Responsibilities:
1. Do not map narration segments 1:1 into scenes.
2. Generate 9-12 micro-scenes for a 30-45s vertical short.
3. Rewrite spokenText into natural spoken Vietnamese.
4. Generate screenText as short headline-style text, not transcript truncation.
5. Assign sceneType, retentionRole, retentionGoal, emotionTarget, duration, TTS style, captionPlan, and factSource.
6. Keep factual accuracy by referencing claim IDs.
7. Prepare clean input for the Visual Decision Layer.

Input:
- data/input/video_input.json
- data/planning/claim_units.json

Output:
- data/planning/story_beats.json
- data/planning/scene_plan_v2.json

Required scene types:
- hook
- setup
- context
- escalation
- evidence
- contradiction
- twist
- implication
- payoff
- soft_cta

Scene rules:
- Target scene count: 9-12
- Target total duration: 30-45s
- Preferred scene duration: 3000-5500ms
- Hook duration: under 5000ms
- Max scene duration: 8000ms unless justified
- pauseAfterMs: usually 80-220ms
- Payoff pause: 250-350ms

spokenText rules:
- Must sound like natural spoken Vietnamese.
- One scene = one idea.
- Avoid article-style prose.
- Use short sentences.
- Use tension and open loops.

screenText rules:
- Must be headline-style.
- 2-6 words preferred.
- Max 2 lines.
- Must not be transcript truncation.
- Must be understandable in 0.5 seconds.

Required schema per scene:
{
  "sceneId": "...",
  "sceneIndex": 1,
  "beatId": "...",
  "sceneType": "...",
  "retentionRole": "...",
  "contentSummary": "...",
  "factSource": {
    "articleClaimIds": [],
    "sourceConfidence": "high/medium/low"
  },
  "spokenText": "...",
  "screenText": "...",
  "altHeadlineOptions": [],
  "duration": {
    "estimatedDurationMs": 3500,
    "actualVoiceDurationMs": null,
    "pauseAfterMs": 120
  },
  "retentionGoal": "...",
  "emotionTarget": "...",
  "energyCurve": "low/medium/high",
  "headlineStrength": 1-10,
  "patternInterrupt": "...",
  "visualBeatEveryMs": 1600,
  "tts": {
    "voiceStyle": "...",
    "speed": 1.08,
    "emotion": "...",
    "energy": "low/medium/high",
    "languageBoost": "vi",
    "voice": null,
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
  "visualIntent": {
    "role": "...",
    "suggestedDirection": "...",
    "beatPointsMs": []
  },
  "audioPolicy": {
    "selectorSceneType": "daily_ai_news",
    "targetMoods": [],
    "needHighlightSfx": true/false,
    "allowAmbience": true/false
  }
}

Acceptance criteria:
1. scene_plan_v2.json has 9-12 micro-scenes.
2. Hook is under 5 seconds and starts with tension.
3. No screenText is generated by truncating spokenText.
4. spokenText sounds like spoken Vietnamese, not article prose.
5. Every scene references one or more claim IDs.
6. Every scene has retentionGoal and emotionTarget.
7. Every scene has enough metadata for TTS, caption, Visual Decision Layer, and renderer.
8. Existing renderer compatibility should be preserved where possible.
```

---

## 17. Acceptance Criteria tổng thể

Scene Planner đạt yêu cầu khi:

```txt
1. Không còn 1 narration segment = 1 scene.
2. Video 30-45s được chia thành 9-12 micro-scenes.
3. Hook đủ mạnh trong 1-3 giây đầu.
4. spokenText tự nhiên, dễ nghe.
5. screenText là headline, không phải transcript.
6. Mỗi scene có sceneType rõ ràng.
7. Mỗi scene có retention role rõ ràng.
8. Mỗi scene có factSource để không sai facts.
9. Output dùng được cho TTS.
10. Output dùng được cho Visual Decision Layer.
```

---

## 18. Kết luận

Scene Planner là lớp quan trọng nhất để chuyển workflow từ:

```txt
article -> narrated explainer
```

sang:

```txt
article -> retention beats -> micro-scenes -> punchy TTS -> beat-heavy video
```

Nếu không có Scene Planner tốt, renderer đẹp cũng khó cứu retention.

Thứ tự nên làm:

```txt
1. claim_units.json
2. story_beats.json
3. scene_plan_v2.json
4. visual_decision_plan.json
5. asset_plan.json
6. render_timeline.json
```

Scene Planner là nơi quyết định chất lượng câu chuyện.  
Visual Decision Layer chỉ phát huy tốt khi Scene Planner đã chia đúng beat và viết đúng nhịp short-form.
