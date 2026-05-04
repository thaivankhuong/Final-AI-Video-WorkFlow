# Commands

## First prompts to use tomorrow
Nếu gọi Hermes:
```text
đọc .planning/PROGRESS.md
đọc .planning/NEXT_STEPS.md
đọc .planning/TASKS.md
```

## Main workflow
Run news intake:
```bash
python3 -m content.scripts.daily_ai_news
```

## Production pipeline V1
Build normalized input from latest run of a date:
```bash
python3 scripts/01_build_video_input.py --date YYYY-MM-DD
```

Build scene plan with current default planner:
```bash
python3 scripts/02_build_scene_plan.py --date YYYY-MM-DD
```

Force MMX editorial planner explicitly:
```bash
python3 scripts/02_build_scene_plan.py --date YYYY-MM-DD --planner mmx_editorial
```

Generate TTS per scene:
```bash
python3 scripts/03_generate_tts.py --date YYYY-MM-DD --voice Vietnamese_kindhearted_girl
```

Build caption timeline:
```bash
python3 scripts/04_build_caption_timeline.py --date YYYY-MM-DD
```

Build visual manifest:
```bash
python3 scripts/05_build_visual_manifest.py --date YYYY-MM-DD
```

Select BGM/SFX:
```bash
python3 scripts/06_select_audio_assets.py --date YYYY-MM-DD
```

Build master timeline:
```bash
python3 scripts/07_build_master_timeline.py --date YYYY-MM-DD
```

Render final video:
```bash
python3 scripts/09_render_video.py --date YYYY-MM-DD
```

## Current sample run to inspect
Pipeline root:
```text
output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/
```

Important files in that run:
```text
video_input.json
claim_units.json
story_beats.json
scene_plan_v2.json
scene_plan.json
tts_manifest.json
captions/caption_timeline.json
visual_manifest.json
selected_audio_plan.json
master_timeline.json
```

## Quick verification commands
Syntax check pipeline scripts:
```bash
python3 -m py_compile scripts/*.py
```

Check planner metadata inside current sample run:
```bash
python3 - <<'PY'
import json
from pathlib import Path
p = Path('output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/scene_plan.json')
data = json.loads(p.read_text())
print(json.dumps(data.get('planner', {}), ensure_ascii=False, indent=2))
PY
```

Check whether MMX path still fell back:
```bash
python3 - <<'PY'
import json
from pathlib import Path
p = Path('output/pipeline/daily-ai-news/2026-04-30/001__150913__theverge__mechahitler-might-be-a-bad-look-for-the-ai-safety-defender/scene_plan.json')
data = json.loads(p.read_text())
planner = data.get('planner', {})
print('type =', planner.get('type'))
print('stage =', planner.get('stage'))
print('fallbackReason =', planner.get('fallbackReason'))
PY
```

## One-shot rerun after planner hardening
```bash
python3 scripts/02_build_scene_plan.py --date 2026-04-30 --planner mmx_editorial && \
python3 scripts/03_generate_tts.py --date 2026-04-30 --voice Vietnamese_kindhearted_girl && \
python3 scripts/04_build_caption_timeline.py --date 2026-04-30 && \
python3 scripts/05_build_visual_manifest.py --date 2026-04-30 && \
python3 scripts/06_select_audio_assets.py --date 2026-04-30 && \
python3 scripts/07_build_master_timeline.py --date 2026-04-30
```

## Commands / prompts to use with Hermes
- "đọc .planning/PROGRESS.md rồi tiếp tục"
- "tiếp tục theo NEXT_STEPS.md"
- "kiểm tra planner metadata của sample run 2026-04-30"
- "tiếp tục phase 8 MMX reliability hardening"
- "update TASKS.md sau khi xong bước này"

## Windows path note
Project from Windows Explorer:
```text
\\wsl.localhost\Ubuntu\home\atom\Project\Final-AI-Video-WorkFlow
```
