# AI Daily News Progress

Project root: `/home/atom/Project/Final-AI-Video-WorkFlow`

Mục tiêu hiện tại:
- Thu thập tin AI từ 5 nguồn
- Chọn 1 bài tốt nhất mỗi lần chạy
- Không lặp lại URL đã dùng trước đó
- Sinh script tiếng Việt bằng `mmx text chat`
- Tách TTS segments
- Lưu mỗi lần chạy thành 1 bundle riêng, không ghi đè file cũ

---

## 1. Trạng thái hiện tại

### Hoàn thành
- [x] Tạo workflow local Python cho daily AI news
- [x] Fetch từ 5 nguồn:
  - The Verge
  - MIT Technology Review
  - OpenAI News
  - Anthropic News
  - Google AI Blog
- [x] Normalize bài viết về cùng schema
- [x] Filter bài trong cửa sổ 48 giờ gần nhất
- [x] Score bài theo:
  - recency
  - importance
  - AI relevance
  - source priority
  - video potential
- [x] Chọn 1 bài tốt nhất
- [x] Dùng `mmx text chat` để sinh script tiếng Việt
- [x] Tách script thành `segments.json` cho TTS
- [x] Tránh chọn lại URL đã dùng ở lần chạy sau
- [x] Lưu output theo bundle riêng, không ghi đè file cũ
- [x] Tạo `latest-run.json` để trỏ tới run mới nhất

### Chưa làm
- [ ] Import workflow này vào n8n
- [ ] Tạo node `Execute Command` trong n8n để chạy workflow
- [ ] Tạo bước TTS thực tế từ `segments.json`
- [ ] Tạo bước render video
- [ ] Tạo `manifest.json` theo ngày để xem lịch sử run đẹp hơn
- [ ] Tạo rule “nếu hết bài mới thì dừng, không sinh script nữa”

---

## 2. File code chính

### Workflow source
- `content/scripts/daily_ai_news/__init__.py`
- `content/scripts/daily_ai_news/fetch.py`
- `content/scripts/daily_ai_news/sources.py`
- `content/scripts/daily_ai_news/normalizer.py`
- `content/scripts/daily_ai_news/filter.py`
- `content/scripts/daily_ai_news/scorer.py`
- `content/scripts/daily_ai_news/selector.py`
- `content/scripts/daily_ai_news/script_generator.py`
- `content/scripts/daily_ai_news/segmenter.py`
- `content/scripts/daily_ai_news/__main__.py`

### Output root
- `content/scripts/daily-ai-news/`

---

## 3. Cách chạy workflow

Từ root project:

```bash
python3 -m content.scripts.daily_ai_news
```

Expected behavior:
1. Fetch bài mới
2. Bỏ URL đã dùng trước đó
3. Chọn bài tốt nhất tiếp theo
4. Sinh script tiếng Việt bằng MMX
5. Tạo bundle file riêng cho lần chạy đó

---

## 4. Cấu trúc output hiện tại

Mỗi ngày có 1 thư mục:

```text
content/scripts/daily-ai-news/YYYY-MM-DD/
```

Mỗi lần chạy tạo 1 bundle với format:

```text
NNN__HHMMSS__source__slug__raw-news.json
NNN__HHMMSS__source__slug__selected-article.json
NNN__HHMMSS__source__slug__script.md
NNN__HHMMSS__source__slug__segments.json
```

Ví dụ:

```text
001__231603__theverge__friendly-chatbots-make-more-mistakes__script.md
002__231724__theverge__more-discussion-of-who-would-own-openai__script.md
```

File hỗ trợ:
- `content/scripts/daily-ai-news/YYYY-MM-DD/latest-run.json`
- `content/scripts/daily-ai-news/used-article-urls.json`

---

## 5. Ý nghĩa các file output

### raw-news.json
Lưu toàn bộ bài đã crawl về ở lần chạy đó.

### selected-article.json
Lưu bài được chọn để làm video, gồm:
- title
- url
- source
- publishedAt
- summary
- content
- score
- score_breakdown

### script.md
Script tiếng Việt để làm voice/TTS/video.

### segments.json
Script đã chia nhỏ thành các đoạn phù hợp cho TTS, có:
- index
- text
- word_count
- estimated_duration_sec

### used-article-urls.json
Lưu lịch sử URL đã dùng để lần sau không chọn lại.

### latest-run.json
Trỏ tới bundle mới nhất trong ngày hiện tại.

---

## 6. Trạng thái verify gần nhất

### Đã verify thành công
- `python3 -m py_compile content/scripts/daily_ai_news/*.py`
- `python3 -m content.scripts.daily_ai_news`

### Hành vi đã xác nhận
- Workflow chạy end-to-end
- MMX được dùng để sinh script tiếng Việt
- Chạy lại sẽ bỏ URL đã dùng trước đó
- Chạy lại không ghi đè file cũ
- Mỗi lần chạy tạo bundle mới riêng

---

## 7. Run gần nhất cần kiểm tra

Mở file:
- `content/scripts/daily-ai-news/2026-04-29/latest-run.json`

Nếu muốn xem script mới nhất:
1. mở `latest-run.json`
2. lấy tên file `script`
3. mở file đó trong cùng thư mục ngày

---

## 8. Quy ước làm việc cho các lượt sau

Khi tiếp tục làm việc, ưu tiên check theo thứ tự:

1. `AI_DAILY_NEWS_PROGRESS.md`
2. `content/scripts/daily-ai-news/YYYY-MM-DD/latest-run.json`
3. `content/scripts/daily-ai-news/used-article-urls.json`
4. bundle file mới nhất trong thư mục ngày

---

## 9. Next recommended steps

### Ưu tiên cao
1. Import vào n8n bằng `Execute Command`
2. Dùng `latest-run.json` để n8n biết bundle mới nhất
3. Từ `segments.json` đi sang bước TTS

### Ưu tiên trung bình
4. Tạo `manifest.json` theo ngày để list toàn bộ run trong ngày
5. Nếu hết bài mới thì dừng thay vì fallback chọn lại bài cũ

### Ưu tiên sau
6. Nối sang render video
7. Nối sang publish / notify

---

## 10. Ghi chú quan trọng

- Workflow hiện đang ưu tiên The Verge theo đúng yêu cầu
- URL đã dùng sẽ bị loại ở lần chạy sau
- Script tiếng Việt hiện sinh qua `mmx text chat`
- Không dùng FastAPI Bridge
- Output đã được đổi sang kiểu versioned bundle để tránh mất file do ghi đè
