# SpokenText Spec + Narrative Validator Rules

Mục tiêu
- Viết lại chuẩn `spokenText` để TTS nghe liền mạch như một câu chuyện ngắn hoàn chỉnh.
- Định nghĩa bộ `narrative validator rules` để chặn các scene nghe rời rạc, câu treo, boilerplate, và thiếu continuity.
- Giữ nguyên downstream contract hiện tại: `scene_plan.json -> TTS -> captions -> master_timeline -> render`.

Phạm vi
- Tài liệu này chỉ chốt spec và validator rules.
- Chưa sửa code trong tài liệu này.
- Mọi thay đổi code sau này phải ưu tiên additive, backward-compatible, và không phá pipeline đang chạy.

---

## 1. Bối cảnh hiện tại

Pipeline đúng về kiến trúc dữ liệu:
- `claim_units -> story_beats -> scene_plan_v2 -> scene_plan -> TTS -> captions -> visual/audio -> master_timeline -> render`

Nhưng `spokenText` hiện chưa đạt vai trò narration.

Triệu chứng đã thấy trong run thực tế:
- câu mở theo template quá cơ học
- nhiều câu nghe như label của beat chứ không phải câu kể tự nhiên
- có scene kết thúc lửng hoặc treo logic
- ghép toàn bộ TTS từ đầu tới cuối nghe như danh sách bullet thay vì một story arc

Kết luận:
- vấn đề chính không phải chất giọng TTS
- vấn đề chính là text contract đưa vào TTS

---

## 2. Mục tiêu đúng của `spokenText`

`spokenText` không phải là:
- mô tả machine-readable của beat
- bản đọc lại `screenText`
- câu template để lấp chỗ trống

`spokenText` phải là:
- câu narration tiếng Việt tự nhiên để đọc thành voiceover
- tự đứng vững ở mức scene-local
- nhưng đồng thời nối được với scene trước và mở được cho scene sau
- khi ghép toàn bộ các scene lại, người nghe vẫn hiểu đây là một câu chuyện liên tục

Tiêu chuẩn nghe:
- nếu tắt hình và chỉ bật audio, người nghe vẫn nắm được mạch chuyện
- không cần nhìn caption hay visual để hiểu logic chuyển ý

---

## 3. Canonical distinction: `spokenText` vs `screenText`

### `spokenText`
Mục đích:
- dùng cho TTS
- ưu tiên tự nhiên, rõ nghĩa, continuity

Tính chất:
- gần spoken Vietnamese
- có nhịp kể chuyện
- có chức năng chuyển ý
- có thể dài hơn `screenText`

### `screenText`
Mục đích:
- dùng cho visual/headline/caption emphasis
- ưu tiên punchy, ngắn, retention-friendly

Tính chất:
- ngắn hơn
- không cần đủ chủ vị hoàn chỉnh như narration
- có thể mang tính slogan/headline

Rule cứng:
- `spokenText` và `screenText` không được collapse thành cùng một logic viết
- `spokenText` không được chỉ là bản diễn xuôi của `screenText`

---

## 4. SpokenText Spec

### 4.1. Chức năng bắt buộc
Mỗi `spokenText` phải làm được ít nhất 2 việc:
1. truyền 1 thông tin hoặc 1 nhịp ý nghĩa rõ ràng
2. giữ continuity của story arc

### 4.2. Hình thái câu
Mỗi scene nên là:
- 1 câu hoàn chỉnh
hoặc
- 2 câu ngắn, nếu cần chuyển ý rõ hơn

Ưu tiên:
- 1 câu gọn, nghe tự nhiên
- tránh 3 câu trở lên trong 1 scene vì dễ làm rối timing

### 4.3. Độ dài khuyến nghị
Theo spoken delivery, mỗi scene nên nhắm tới:
- khoảng 8–22 từ hữu ích
- tối đa mềm: 28 từ
- vượt ngưỡng này chỉ khi beat cần setup/evidence đặc biệt

Lưu ý:
- validator nên đo theo số từ và thời lượng ước lượng, không chỉ số ký tự

### 4.4. Tính hoàn chỉnh ngữ nghĩa
`spokenText` phải:
- có nghĩa độc lập nếu nghe riêng scene đó
- không kết thúc bằng cấu trúc lửng
- không dùng dấu hỏi khi thực chất chưa đặt được câu hỏi trọn vẹn
- không cắt giữa một mệnh đề chính

Ví dụ không đạt:
- `Nếu bạn đang theo dõi cuộc chiến pháp lý giữa Elon Musk và Sam Altman, thì?`
- `Cuộc tranh chấp này xoay quanh tương lai của OpenAI, công ty mà chính Musk đã.`
- `Chi tiết cụ thể được đưa ra là Ngoài việc nghe trực tiếp, đội ngũ phóng viên...`

### 4.5. Continuity role
Mỗi scene phải mang 1 vai trò kể chuyện rõ ràng:
- `open`: mở câu hỏi / mở bối cảnh / mở tension
- `bridge`: nối sang thông tin kế tiếp / tăng stakes / thêm evidence
- `land`: chốt ý / twist / implication / payoff

Không được để toàn bộ scenes đều là cùng một kiểu phát ngôn giải thích.

### 4.6. Beat-aware writing
`spokenText` phải tương thích với `beatType`/`sceneType`:

- `hook`
  - mở tension nhanh
  - gợi câu hỏi hoặc stakes
  - không được dùng mở đầu giáo khoa kiểu giải thích dài dòng

- `setup`
  - định vị bối cảnh ngắn gọn
  - trả lời một phần câu hỏi từ hook

- `escalation`
  - tăng áp lực / tăng stakes / mở thêm conflict

- `evidence`
  - khóa thông tin factual rõ nhất
  - tránh boilerplate như “chi tiết cụ thể được đưa ra là”

- `contradiction`
  - chỉ rõ điểm va nhau của hai ý/fact/lập luận

- `twist`
  - tạo chuyển hướng nhận thức
  - nên bắt đầu bằng nhịp nối tự nhiên, không phải label “cú xoay” cứng nhắc

- `implication`
  - trả lời “vì sao chuyện này đáng quan tâm”

- `payoff` / `ending`
  - chốt ý, mở dư âm, hoặc neo consequence
  - không lặp lại nguyên setup/hook theo cách khác chữ

### 4.7. Anti-boilerplate rule
Không dùng lặp lại hàng loạt các scaffold như:
- `Bối cảnh của câu chuyện nằm ở đây:`
- `Chi tiết cụ thể được đưa ra là`
- `Cú xoay của câu chuyện là`
- `Điều này đáng nói vì`
- `Điểm chốt cuối cùng là`

Các mẫu này chỉ được xem là fallback tạm thời trong code legacy.

Chuẩn mới:
- narration phải nghe như biên tập viên đang kể
- không nghe như hệ thống đang gắn nhãn beat

### 4.8. Fact-grounded but not raw-claim-like
`spokenText` phải bám fact source, nhưng không được đọc lại claim theo dạng thô.

Nó nên:
- rewrite thành spoken Vietnamese
- giữ đúng factual meaning
- bỏ cấu trúc lặp, cứng, và dấu vết extraction

### 4.9. Audio-first readability
Khi đọc thành tiếng, `spokenText` phải:
- có nhịp nghỉ tự nhiên
- ít nested clause
- tránh danh từ chuỗi dài khó nghe
- tránh chèn quá nhiều proper nouns trong cùng một câu nếu không cần

### 4.10. Visual independence
`spokenText` không được phụ thuộc vào hình để hoàn tất ý chính.

Không nên có các câu kiểu:
- `Như bạn thấy ở đây...`
- `Ở màn hình này...`
- `Cái này cho thấy...`
trừ khi visual thật sự là một phần bắt buộc của fact và vẫn phải rewrite sao cho audio-only listener hiểu được.

---

## 5. Story Arc Requirements

Toàn bộ danh sách `spokenText` của 1 video phải tạo thành 1 mini-story.

Một arc đạt yêu cầu thường có:
1. hook: câu hỏi hoặc tension
2. setup: bối cảnh
3. escalation/evidence: chi tiết làm rõ
4. twist/contradiction: đổi góc nhìn hoặc siết conflict
5. implication: tại sao người nghe nên quan tâm
6. payoff/ending: câu chốt hoặc dư âm cuối

Rule cứng:
- khi nối tất cả `spokenText` theo thứ tự scene, transcript tổng phải nghe như một đoạn narration liên tục
- không được nghe như 10 câu rời của 10 thẻ info

---

## 6. Narrative Validator Rules

Validator mới không thay validator shape hiện tại; nó là lớp bổ sung.

### 6.1. Rule group A: sentence completeness
Fail nếu `spokenText`:
- rỗng hoặc chỉ toàn filler
- kết thúc bằng từ/cấu trúc treo như:
  - `thì`
  - `là`
  - `đã`
  - `đang`
  - `ở đây:`
  - `xoay quanh`
- kết thúc bằng dấu `?` nhưng không tạo thành câu hỏi hoàn chỉnh
- kết thúc giữa mệnh đề quan hệ hoặc giữa noun phrase
- không có verb/action rõ trong câu chính, trừ các headline hook cực ngắn đã được whitelist riêng

Mức độ:
- lỗi này nên là `error`

### 6.2. Rule group B: anti-template repetition
Detect lặp cấu trúc mở câu giữa nhiều scene.

Warn hoặc fail nếu:
- 3 scene trở lên dùng cùng một scaffolding prefix
- tỷ lệ scene dùng boilerplate template vượt ngưỡng, ví dụ > 40%
- nhiều scene bắt đầu bằng cùng một kiểu meta-commentary về beat thay vì kể fact

Ví dụ prefix cần theo dõi:
- `bối cảnh của câu chuyện`
- `chi tiết cụ thể được đưa ra`
- `cú xoay của câu chuyện`
- `điều này đáng nói`
- `điểm chốt`

Mức độ:
- lặp 2 lần: `warn`
- lặp 3 lần trở lên hoặc >40% scenes: `error`

### 6.3. Rule group C: local continuity
Kiểm tra từng cặp scene liền kề.

Validator phải hỏi:
- scene sau có tiếp ý scene trước không?
- scene sau có đột ngột reset ngữ cảnh không?
- hai scene liên tiếp có đang nói gần như cùng một ý bằng cách khác không?

Fail/warn nếu:
- transition bị reset cứng như mở lại từ đầu
- setup xuất hiện sau evidence mà không có lý do
- payoff lặp lại nội dung hook/setup
- hai scene adjacent có overlap ý quá lớn

Mức độ:
- adjacency overlap cao: `warn`
- adjacency break mạnh: `error`

### 6.4. Rule group D: beat-to-line fitness
`spokenText` phải phù hợp với beat.

Ví dụ:
- hook mà quá giải thích, không tension: `warn`
- evidence mà toàn câu mơ hồ, không có fact lock: `warn/error`
- ending mà mở thêm thông tin mới thay vì chốt: `warn`
- contradiction/twist mà không có cảm giác đổi hướng: `warn`

### 6.5. Rule group E: spoken vs screen divergence
Kiểm tra mức khác biệt giữa `spokenText` và `screenText`.

Fail/warn nếu:
- `spokenText` chỉ là `screenText` kéo dài thêm vài chữ
- `spokenText` mất vai trò narration riêng
- `screenText` và `spokenText` trùng logic quá nhiều scene liên tiếp

Mức độ:
- divergence yếu ở 1–2 scene: `warn`
- lặp hệ thống trên toàn video: `error`

### 6.6. Rule group F: audio-only comprehension
Ghép toàn bộ `spokenText` thành một transcript và đánh giá ở mức video.

Validator phải check:
- có hiểu được chuyện gì đang xảy ra không?
- có biết conflict chính là gì không?
- có biết vì sao chuyện này đáng chú ý không?
- có câu cuối chốt được ý hay để rơi không?

Fail nếu transcript tổng:
- nghe như bullet list
- không có arc rõ ràng
- mở mạnh nhưng không payoff
- chứa nhiều câu lặp ý, chỉ đổi wording

### 6.7. Rule group G: duration-readability fit
Kiểm tra xem độ dài câu có phù hợp với duration dự kiến và nhịp TTS không.

Warn/fail nếu:
- câu quá dài so với duration beat
- câu quá ngắn đến mức tạo cảm giác giật cục liên tục
- scene timing và nhịp kể bị mismatch rõ rệt

### 6.8. Rule group H: forbidden phrasing
Danh sách blacklisted/soft-blacklisted phrase nên có.

Hard blacklist mẫu treo:
- `thì?`
- `đã.`
- `ở đây:` ở cuối scaffold mà không rewrite
- `là` kết ở cuối nhịp mở

Soft blacklist mẫu boilerplate:
- `bối cảnh của câu chuyện nằm ở đây`
- `chi tiết cụ thể được đưa ra là`
- `cú xoay của câu chuyện là`
- `điều này đáng nói vì`
- `điểm chốt cuối cùng là`

Soft blacklist không có nghĩa cấm tuyệt đối vĩnh viễn, nhưng nếu dùng phải có ngữ cảnh justify rất rõ.

---

## 7. Validator output contract đề xuất

Narrative validator nên trả về cấu trúc như:
- `ok: bool`
- `score: number` (0-100)
- `errors: []`
- `warnings: []`
- `sceneChecks: []`
- `adjacencyChecks: []`
- `globalChecks: []`

Ví dụ rule ids nên có:
- `sentence.incomplete`
- `sentence.trailing-fragment`
- `template.repetition`
- `continuity.adjacent-reset`
- `continuity.adjacent-overlap`
- `beat.hook-low-tension`
- `beat.ending-no-payoff`
- `spoken.screen-too-similar`
- `global.audio-arc-weak`
- `duration.readability-mismatch`

Ngưỡng gợi ý:
- có bất kỳ `error` critical nào -> fail validator
- nhiều `warn` liên quan continuity/arc -> không fail cứng ở phase đầu, nhưng phải log rõ để rewrite pass xử lý

---

## 8. Rollout strategy trước khi code

### Phase 1: spec-first
- chốt tài liệu này
- dùng nó làm source of truth cho bước code

### Phase 2: validator-first
- thêm narrative validator đọc `scene_plan_v2` hoặc `scene_plan.json`
- chưa cần rewrite generator ngay
- mục tiêu: đo được chất lượng hiện tại, thấy lỗi có hệ thống

### Phase 3: rewrite pass
- thêm narration rewrite pass giữa `scene_plan_v2` và `scene_plan`
- dùng validator làm gate

### Phase 4: improve fallback writer
- thay generic spoken templates cứng bằng beat-aware spoken patterns tự nhiên hơn

### Phase 5: arc-first artifact
- cân nhắc thêm `narration_arc.json` nếu rewrite pass vẫn chưa đủ

---

## 9. Files likely to change in implementation phase

Primary files:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/editorial_scene_plan.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/validate_scene_plan.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/02_build_scene_plan.py`

Likely new files:
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/narration_validator.py`
- `/home/atom/Project/Final-AI-Video-WorkFlow/scripts/scene_planner/narration_rewrite.py`

Likely new artifacts:
- `output/pipeline/daily-ai-news/YYYY-MM-DD/<runStem>/narration_review.json`
- optional later: `output/pipeline/daily-ai-news/YYYY-MM-DD/<runStem>/narration_arc.json`

---

## 10. Acceptance criteria

Spec + validator implementation được xem là đúng khi:
- hook/setup/evidence/twist/payoff nghe nối được với nhau
- không còn scene câu treo
- boilerplate beat-label giảm mạnh hoặc bị loại
- transcript tổng nghe như một voiceover liên tục
- audio-only listener vẫn hiểu câu chuyện
- downstream contract của pipeline không đổi

---

## 11. Decision log

Quyết định chính:
- giữ `scene_plan.json` là canonical downstream contract
- sửa chất lượng `spokenText` upstream, không đập pipeline render/TTS hiện tại
- narrative validator là lớp quality gate mới, không thay validator shape cũ
- implementation nên theo thứ tự: spec -> validator -> rewrite -> fallback improvements

---

## 12. Next step sau tài liệu này

Bước tiếp theo nên làm:
1. chốt rule severity và output schema của narrative validator
2. quyết định validator chạy trên `scene_plan_v2`, `scene_plan.json`, hay cả hai
3. rồi mới code narrative validator
4. sau khi đo chất lượng run hiện tại, mới viết rewrite pass
