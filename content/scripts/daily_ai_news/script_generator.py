#!/usr/bin/env python3
"""
Generate a Vietnamese video script from the selected article.
Priority:
1. MMX CLI via Windows mmx.cmd
2. Anthropic HTTP API
3. OpenAI HTTP API
4. Local fallback template
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from textwrap import shorten

import httpx

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """Bạn là một biên tập viên video AI chuyên nghiệp.

NHIỆM VỤ: Viết kịch bản bản tin video AI cho người xem Việt Nam.

YÊU CẦU:
- Ngôn ngữ: Tiếng Việt tự nhiên, dễ hiểu
- Độ dài: 1.5–3 phút đọc (khoảng 220-380 từ)
- Giọng văn: thân thiện, hào hứng, chuyên nghiệp
- Cấu trúc bắt buộc:
  1. Mở đầu hook ngắn
  2. Nêu luận điểm chính của bài
  3. Giải thích cơ chế hoặc nguyên nhân cụ thể
  4. Đẩy sang hệ quả hoặc mâu thuẫn lớn hơn
  5. Kết lại bằng nhận định ngắn
- Mỗi đoạn phải nối trực tiếp với đoạn trước, không được reset câu chuyện
- Ưu tiên chuỗi lập luận nguyên nhân -> diễn biến -> hệ quả
- Nếu nguồn chỉ có ít dữ kiện, tuyệt đối không bịa thêm fact; hãy đào sâu hệ quả từ đúng dữ kiện có sẵn
- KHÔNG bullet list
- KHÔNG markdown
- KHÔNG thêm tiêu đề, nhãn mục, hay giải thích ngoài phần script
- Phù hợp cho voiceover
"""

USER_PROMPT_TEMPLATE = """Dựa trên bài viết sau, hãy viết kịch bản video:

TIÊU ĐỀ: {title}
NGUỒN: {source}
NGÀY: {published_at}
LINK: {url}
TÓM TẮT: {summary}
NỘI DUNG: {content}

Hãy viết kịch bản video tiếng Việt hoàn chỉnh.
"""


def _source_label(source: str) -> str:
    labels = {
        "theverge": "The Verge",
        "mit": "MIT Technology Review",
        "openai": "OpenAI",
        "anthropic": "Anthropic",
        "google": "Google AI Blog",
    }
    return labels.get(source, source)


def _cleanup_script(text: str) -> str:
    lines = [line.strip() for line in text.splitlines()]
    bad_prefixes = [
        "\\wsl.localhost",
        "CMD.EXE was started",
        "UNC paths are not supported.",
    ]
    cleaned = []
    for line in lines:
        if not line:
            continue
        if any(line.startswith(prefix) for prefix in bad_prefixes):
            continue
        if line.startswith("'") and "\\wsl.localhost" in line:
            continue
        cleaned.append(line)
    text = "\n".join(cleaned).strip()
    return text


def _build_user_prompt(title: str, source: str, published_at: str, url: str, summary: str, content: str) -> str:
    return USER_PROMPT_TEMPLATE.format(
        title=title,
        source=source,
        published_at=published_at,
        url=url,
        summary=summary,
        content=content[:2200],
    )


def _get_windows_temp_dir() -> Path:
    mmx_path = shutil.which("mmx") or ""
    if mmx_path.startswith("/mnt/c/Users/"):
        parts = Path(mmx_path).parts
        # /mnt/c/Users/<user>/...
        if len(parts) >= 5:
            username = parts[4]
            return Path(f"/mnt/c/Users/{username}/AppData/Local/Temp")
    return Path("/mnt/c/Users/Admin/AppData/Local/Temp")


def _to_windows_path(source_path: Path) -> str:
    text = str(source_path)

    if re.match(r"^[A-Za-z]:[\\/]", text):
        return text.replace("/", "\\")

    mount_match = re.match(r"^/mnt/([A-Za-z])/(.*)$", text)
    if mount_match:
        drive = mount_match.group(1).upper()
        remainder = mount_match.group(2).replace("/", "\\")
        return f"{drive}:\\{remainder}"

    raise RuntimeError(f"Unsupported path for Windows conversion: {source_path}")


def _call_mmx(title: str, source: str, published_at: str, url: str, summary: str, content: str) -> str:
    user_prompt = _build_user_prompt(title, source, published_at, url, summary, content)
    temp_dir = _get_windows_temp_dir()
    temp_dir.mkdir(parents=True, exist_ok=True)
    fd, temp_path = tempfile.mkstemp(suffix=".json", dir=temp_dir)
    os.close(fd)

    try:
        with open(temp_path, "w", encoding="utf-8") as f:
            json.dump([{"role": "user", "content": user_prompt}], f, ensure_ascii=False)

        win_temp_path = _to_windows_path(Path(temp_path))
        compact_system_prompt = " ".join(SYSTEM_PROMPT.split())
        cmd = [
            "cmd.exe",
            "/c",
            "mmx.cmd",
            "text",
            "chat",
            "--non-interactive",
            "--output",
            "text",
            "--system",
            compact_system_prompt,
            "--messages-file",
            win_temp_path,
        ]
        result = subprocess.run(cmd, capture_output=True, text=False, timeout=180)
        stdout_text = result.stdout.decode("utf-8", errors="replace")
        stderr_text = result.stderr.decode("utf-8", errors="replace")
        if result.returncode != 0:
            raise RuntimeError(stderr_text.strip() or stdout_text.strip() or f"mmx exited {result.returncode}")
        script = _cleanup_script(stdout_text)
        if not script:
            raise RuntimeError("mmx returned empty output")
        return script
    finally:
        try:
            os.unlink(temp_path)
        except FileNotFoundError:
            pass


def _call_anthropic(title: str, source: str, published_at: str, url: str, summary: str, content: str) -> str:
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is missing")

    resp = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
        json={
            "model": "claude-sonnet-4-5",
            "max_tokens": 900,
            "system": SYSTEM_PROMPT,
            "messages": [{"role": "user", "content": _build_user_prompt(title, source, published_at, url, summary, content)}],
        },
        timeout=90,
    )
    resp.raise_for_status()
    data = resp.json()
    parts = data.get("content", [])
    texts = [p.get("text", "") for p in parts if p.get("type") == "text"]
    script = "\n".join(t for t in texts if t).strip()
    if not script:
        raise RuntimeError("Anthropic returned empty output")
    return script


def _call_openai(title: str, source: str, published_at: str, url: str, summary: str, content: str) -> str:
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is missing")

    resp = httpx.post(
        "https://api.openai.com/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": "gpt-4o",
            "max_tokens": 900,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": _build_user_prompt(title, source, published_at, url, summary, content)},
            ],
        },
        timeout=90,
    )
    resp.raise_for_status()
    data = resp.json()
    script = data["choices"][0]["message"]["content"].strip()
    if not script:
        raise RuntimeError("OpenAI returned empty output")
    return script


def _local_fallback_script(article: dict) -> str:
    title = article.get("title", "Tin AI nổi bật")
    source = _source_label(article.get("source", "nguồn quốc tế"))
    summary = article.get("summary", "")
    content = article.get("content", "")

    short_summary = shorten(summary.replace("\n", " "), width=220, placeholder="...") if summary else ""
    body = shorten(content.replace("\n", " "), width=900, placeholder="...") if content else short_summary

    if not short_summary and body:
        short_summary = body[:220]
    if not body:
        body = "Bài viết này nói về một cập nhật AI đáng chú ý trong ngày, với tác động trực tiếp đến sản phẩm, người dùng và xu hướng phát triển của ngành."

    return (
        f"Hôm nay có một tin AI nổi bật đến từ {source}. "
        f"Bài viết được chú ý nhất trong ngày mang tiêu đề {title}. "
        f"Điểm khiến chủ đề này đáng quan tâm là vì nó phản ánh rất rõ cách các hệ thống AI hiện nay đang được đánh giá không chỉ ở khả năng tạo ra câu trả lời hay, mà còn ở độ chính xác, độ đáng tin và mức độ an toàn khi đưa vào sử dụng thực tế. "
        f"Theo nội dung bài viết, điểm chính có thể tóm tắt ngắn gọn như sau: {short_summary}. "
        f"Nói cách khác, đây không đơn thuần là một cập nhật nhỏ, mà là một tín hiệu cho thấy ngành AI đang bước vào giai đoạn cạnh tranh sâu hơn về chất lượng đầu ra và trải nghiệm người dùng. "
        f"Với người dùng phổ thông, điều này quan trọng vì các công cụ AI ngày càng xuất hiện nhiều trong học tập, công việc và sáng tạo nội dung. "
        f"Nếu một mô hình nghe có vẻ thân thiện hơn nhưng lại dễ sai hơn, thì đó là vấn đề rất đáng chú ý. "
        f"Với doanh nghiệp và đội ngũ phát triển sản phẩm, câu chuyện này còn liên quan trực tiếp đến cách cân bằng giữa độ tự nhiên trong giao tiếp, mức độ thuyết phục và độ chính xác của hệ thống. "
        f"Từ góc độ thị trường, những phát hiện như vậy cũng có thể ảnh hưởng đến cách các hãng như OpenAI, Anthropic, Google hay nhiều công ty khác tinh chỉnh chiến lược sản phẩm của mình trong thời gian tới. "
        f"Tóm lại, đây là một tin đáng theo dõi nếu bạn muốn hiểu nhanh xu hướng AI mới nhất và lý do vì sao độ tin cậy đang trở thành một tiêu chí ngày càng quan trọng."
    ).strip()


def generate_script(article: dict, target_duration_min: float = 2.0) -> str:
    title = article.get("title", "")
    source = _source_label(article.get("source", ""))
    published_at = article.get("publishedAt", "")
    url = article.get("url", "")
    summary = article.get("summary", "")
    content = article.get("content", "")

    logger.info("Generating script for: %s", title[:80])

    try:
        script = _call_mmx(title, source, published_at, url, summary, content)
        logger.info("Script generated via MMX CLI")
        return script
    except Exception as e:
        logger.warning("MMX generation failed: %s", e)

    if os.environ.get("ANTHROPIC_API_KEY"):
        try:
            script = _call_anthropic(title, source, published_at, url, summary, content)
            logger.info("Script generated via Anthropic API")
            return script
        except Exception as e:
            logger.warning("Anthropic generation failed: %s", e)

    if os.environ.get("OPENAI_API_KEY"):
        try:
            script = _call_openai(title, source, published_at, url, summary, content)
            logger.info("Script generated via OpenAI API")
            return script
        except Exception as e:
            logger.warning("OpenAI generation failed: %s", e)

    logger.warning("All generators failed; using local fallback script generator")
    return _local_fallback_script(article)
