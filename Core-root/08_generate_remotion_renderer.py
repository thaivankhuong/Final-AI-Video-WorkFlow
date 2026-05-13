import sys
import os
import glob
import re
import shutil
import subprocess
import tempfile
import json
from pathlib import Path

# Add project root to path so we can import pipeline_common
project_root = Path(__file__).resolve().parent.parent
sys.path.append(str(project_root))

import argparse
from scripts.pipeline_common import (
    load_json, save_json, get_pipeline_dir, resolve_latest_run, run_codex_text_prompt
)

REMOTION_DIR = project_root / 'tools' / 'remotion'
GENERATED_COMPOSITIONS_DIR = REMOTION_DIR / 'src' / 'compositions' / 'generated'
REGISTRY_PATH = REMOTION_DIR / 'src' / 'compositions' / 'registry.ts'
SKILLS_DIR = project_root / 'Skills' / 'skills' / 'skills' / 'remotion'

MAX_AUTOFIX_ATTEMPTS = 3

def get_next_version_number() -> int:
    # Look for existing DailyAiNewsDynamicV*.tsx files
    GENERATED_COMPOSITIONS_DIR.mkdir(parents=True, exist_ok=True)
    pattern = str(GENERATED_COMPOSITIONS_DIR / "DailyAiNewsDynamicV*.tsx")
    files = glob.glob(pattern)
    
    max_v = 4 # Base is V4
    for f in files:
        match = re.search(r'DailyAiNewsDynamicV(\d+)\.tsx', os.path.basename(f))
        if match:
            v = int(match.group(1))
            if v > max_v:
                max_v = v
    return max_v + 1

def read_skills() -> str:
    content = ""
    skill_md = SKILLS_DIR / "SKILL.md"
    if skill_md.exists():
        content += f"--- {skill_md.name} ---\n{skill_md.read_text(encoding='utf-8')}\n\n"
        
    rules_dir = SKILLS_DIR / "rules"
    if rules_dir.exists():
        for rule_file in rules_dir.glob("*.md"):
            content += f"--- {rule_file.name} ---\n{rule_file.read_text(encoding='utf-8')}\n\n"
            
    return content

def insert_into_registry(version: int):
    registry_content = REGISTRY_PATH.read_text(encoding='utf-8')
    
    component_name = f"DailyAiNewsDynamicV{version}"
    import_statement = f"import {{{component_name}}} from './generated/{component_name}';"
    template_def = f"""  {{
    id: '{component_name}',
    label: 'Daily AI News Dynamic V{version}',
    styleFamily: 'content_driven_compiler',
    component: {component_name},
  }},"""

    # Insert import
    import_block = f"// [BEGIN_GENERATED_IMPORTS]\n{import_statement}\n// [END_GENERATED_IMPORTS]"
    registry_content = re.sub(
        r'// \[BEGIN_GENERATED_IMPORTS\].*?// \[END_GENERATED_IMPORTS\]',
        import_block,
        registry_content,
        flags=re.DOTALL
    )

    # Insert template
    template_block = f"// [BEGIN_GENERATED_TEMPLATES]\n{template_def}\n  // [END_GENERATED_TEMPLATES]"
    registry_content = re.sub(
        r'// \[BEGIN_GENERATED_TEMPLATES\].*?// \[END_GENERATED_TEMPLATES\]',
        template_block,
        registry_content,
        flags=re.DOTALL
    )

    REGISTRY_PATH.write_text(registry_content, encoding='utf-8')
    return component_name

def compile_typescript(candidate_output_path: Path) -> str:
    print(f"    -> Running focused typecheck for {candidate_output_path.name}", flush=True)
    base_tsconfig = REMOTION_DIR / 'tsconfig.json'
    candidate_relative = candidate_output_path.relative_to(REMOTION_DIR).as_posix()
    registry_relative = REGISTRY_PATH.relative_to(REMOTION_DIR).as_posix()

    temp_tsconfig_payload = {
        "extends": "./tsconfig.json",
        "include": [],
        "exclude": ["src/compositions/generated/*.tsx"],
        "files": [
            "src/index.ts",
            "src/Root.tsx",
            registry_relative,
            candidate_relative,
        ],
    }

    with tempfile.NamedTemporaryFile(
        mode='w',
        suffix='.json',
        delete=False,
        encoding='utf-8',
        dir=REMOTION_DIR,
    ) as temp_tsconfig_file:
        json.dump(temp_tsconfig_payload, temp_tsconfig_file, ensure_ascii=False, indent=2)
        temp_tsconfig_path = Path(temp_tsconfig_file.name)

    try:
        result = subprocess.run(
            ["npx.cmd" if os.name == "nt" else "npx", "tsc", "--noEmit", "-p", str(temp_tsconfig_path.name)],
            cwd=str(REMOTION_DIR),
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            return result.stdout + "\n" + result.stderr
        return ""
    finally:
        temp_tsconfig_path.unlink(missing_ok=True)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--date', required=True)
    args = parser.parse_args()

    print("=== 08. Generating Remotion Renderer (Video Brain) ===")
    bundle = resolve_latest_run(project_root, args.date)
    pipeline_dir = get_pipeline_dir(project_root, args.date, bundle['runStem'])

    timeline_path = pipeline_dir / 'master_timeline.json'
    if not timeline_path.exists():
        print(f"Error: {timeline_path} not found.")
        sys.exit(1)
        
    timeline_data = timeline_path.read_text(encoding='utf-8')
    skills_content = read_skills()
    
    next_v = get_next_version_number()
    component_name = f"DailyAiNewsDynamicV{next_v}"
    output_path = GENERATED_COMPOSITIONS_DIR / f"{component_name}.tsx"
    
    print(f"[*] Target Component: {component_name}")
    
    # 1. Base Prompt
    base_prompt = f"""
Bạn là GPT-5.4 / Codex trong vai trò VIDEO BRAIN + REMOTION DIRECTOR.
Nhiệm vụ của bạn là sinh ra MỘT file component duy nhất có tên `{component_name}` để render video tự động từ nội dung đầu vào.

MỤC TIÊU TỐI THƯỢNG:
- Không tạo ra thêm một bản reskin của cùng họ template cũ.
- Phải tạo ra một renderer có visual grammar thật sự khác biệt, có scene choreography khác biệt, và khiến người xem bị cuốn vào nội dung.
- Mỗi scene phải đọc đúng nội dung của chính scene đó rồi tự quyết định cách diễn đạt hấp dẫn nhất về mặt thị giác, nhịp điệu, phân tầng thông tin, và cảm xúc.

YÊU CẦU BẮT BUỘC:
1. Bạn phải tuân thủ tuyệt đối các quy tắc trong tài liệu (SKILL.md và rules/*.md) dưới đây.
2. Bạn chỉ được dùng import, type, helper, API, component, field thật sự tồn tại trong project hiện tại.
3. File component xuất ra phải đọc properties từ `TimelineProps` (được định nghĩa trong `../types`).
4. Xuất mã nguồn thuần túy trong khối ```tsx ... ```, không giải thích ngoài code.
5. Code phải chạy được với `tsc --noEmit`.
6. Nếu một field không chắc chắn tồn tại, hãy đọc theo kiểu defensive runtime-safe thay vì bịa thêm helper hoặc type mới không có thật.

NHIỆM VỤ SÁNG TẠO CỐT LÕI:
- Bạn phải đọc dữ liệu video lần này như một editorial director.
- Với mỗi scene, hãy suy ra:
  - ý chính người xem phải nhớ
  - cảm xúc cần kích hoạt trong 1-2 giây đầu của scene
  - hình thức thị giác phù hợp nhất để làm ý đó hấp dẫn
  - nhịp tiết lộ thông tin phù hợp với thoại, caption, beat, transition
- Bạn phải tự tận dụng kỹ năng/rule trong tài liệu để chọn cách trình bày phù hợp với từng scene, không được dùng một công thức cố định cho mọi scene.

ANTI-TEMPLATE / ANTI-CLONE REQUIREMENTS:
TUYỆT ĐỐI KHÔNG làm theo kiểu “cùng engine cũ nhưng đổi màu/đổi spacing”.
Hãy tránh lặp lại các dấu hiệu của same template family như:
- lặp lại cùng một page grammar cho đa số scene
- lạm dụng cùng một bố cục 2 cột card trái/phải xuyên suốt video
- scene nào cũng chỉ là headline + subheadline + supporting points + caption box
- cùng một chrome cố định trên đầu và progress bar quen thuộc dưới chân cho mọi scene
- chỉ đổi text nhưng motion language, reveal pattern, staging, density gần như y hệt

RÀNG BUỘC ĐA DẠNG THỊ GIÁC:
- Mỗi scene phải có lý do tồn tại riêng về mặt trình bày.
- Toàn video phải có nhiều mode thị giác khác nhau, ví dụ tùy nội dung mà chọn: kinetic typography, control-room UI, quote lockup, stat punch, timeline escalation, contrast frame, signal interruption, evidence board, brutalist text wall, minimalist tension frame, dashboard surge, split-screen conflict, spotlight evidence, cascading cards, alert stack, v.v.
- Không được để toàn bộ video bị thống trị bởi chỉ 1-2 layout family.
- Nếu nhiều scene cùng `pageType`, bạn vẫn phải tạo biến thể staging/motion/reveal đủ khác nhau để người xem cảm nhận được sự tiến hóa, không phải copy-paste.

LOGIC SCENE-FIRST:
Với mỗi scene trong dữ liệu đầu vào, hãy ưu tiên như sau:
1. Hiểu nội dung scene nói gì.
2. Hiểu vì sao người xem phải quan tâm.
3. Chọn visual metaphor / layout / motion grammar phù hợp với scene đó.
4. Chỉ sau đó mới map vào code Remotion.

ƯU TIÊN CUỐN HÚT NGƯỜI XEM:
- Hook scene phải giật sự chú ý ngay.
- Explain scene phải làm rõ, không khô cứng.
- Important scene phải tạo cảm giác có trọng lượng.
- Takeaway scene phải để lại dư âm và điểm chốt đáng nhớ.
- Caption, cue, transition, audio response, pacing phải phục vụ nội dung chứ không chỉ “đặt cho có”.

DIVERGENCE CHECK BẮT BUỘC TRƯỚC KHI VIẾT CODE:
Trước khi code, hãy tự kiểm tra ngầm trong suy luận của bạn rằng output sắp viết:
- không phụ thuộc vào một switch renderer lặp lại quá ít pattern cũ
- có sự thay đổi rõ rệt ở layout grammar, reveal grammar, scene progression grammar
- dùng nội dung scene để quyết định hình thức, thay vì ép nội dung vào một khung có sẵn

QUY TẮC TRIỂN KHAI KỸ THUẬT:
- Ưu tiên code sạch, dễ typecheck, nhưng KHÔNG đánh đổi toàn bộ sự khác biệt để lấy an toàn.
- Có thể tạo nhiều scene component nội bộ trong cùng file nếu cần.
- Có thể tạo mapping logic theo scene semantics, motion energy, normalizedText, visual emphasis, cue data, transition hints, caption behavior, audio cues, v.v.
- Chỉ dùng những field thực sự có trong dữ liệu hoặc có thể đọc an toàn từ runtime.
- Không được bịa external dependency mới.

TIÊU CHÍ THÀNH CÔNG:
- Render được.
- Typecheck pass.
- Đọc đúng `TimelineProps` thật của project.
- Quan trọng nhất: nhìn vào video phải cảm thấy đây là một renderer được dẫn dắt bởi nội dung từng scene, không phải cùng một template cũ thay chữ.

--- TÀI LIỆU KỸ THUẬT (SKILLS) ---
{skills_content}

--- DỮ LIỆU ĐẦU VÀO CỦA VIDEO LẦN NÀY ---
{timeline_data}

Hãy xuất mã nguồn cho `{component_name}`:
"""
    
    current_prompt = base_prompt
    success = False
    
    for attempt in range(1, MAX_AUTOFIX_ATTEMPTS + 1):
        print(f"\n[*] Attempt {attempt}/{MAX_AUTOFIX_ATTEMPTS} to generate code...", flush=True)
        try:
            generated_code = run_codex_text_prompt(current_prompt)
        except Exception as e:
            safe_error = str(e).encode('ascii', errors='backslashreplace').decode('ascii')
            print(f"    [!] Error calling Codex: {safe_error}", flush=True)
            sys.exit(1)
            
        if not generated_code.strip():
            print("    [!] Received empty code from Codex.", flush=True)
            sys.exit(1)
            
        print(f"    -> Saving generated code to {output_path.name}", flush=True)
        output_path.write_text(generated_code, encoding='utf-8')
        
        print("    -> Updating registry.ts", flush=True)
        insert_into_registry(next_v)
        
        # Typecheck only the active candidate to avoid stale generated files blocking progress
        error_output = compile_typescript(output_path)
        if not error_output:
            print("    [+] Typecheck passed! Renderer is ready.", flush=True)
            success = True
            break
        else:
            print(f"    [!] Typecheck failed on attempt {attempt}:", flush=True)
            print(error_output, flush=True)
            
            # Prepare auto-fix prompt
            current_prompt = f"""
{base_prompt}

Đoạn code bạn vừa sinh ra đã gặp lỗi TypeScript khi chạy focused lệnh `tsc --noEmit` cho renderer hiện tại.
Đây là lỗi:
```
{error_output}
```

Hãy sửa lỗi và trả về toàn bộ mã nguồn đã được sửa chữa trong khối ```tsx ... ```.
"""

    if not success:
        print("\n[!] Exhausted all auto-fix attempts. Pipeline halted.", flush=True)
        sys.exit(1)
        
    print("\n[+] Saving authoring result...", flush=True)
    result_data = {
        "status": "success",
        "templateId": component_name,
        "attempts": attempt
    }
    save_json(pipeline_dir / 'renderer_authoring_result.json', result_data)
    print("=== Done ===", flush=True)

if __name__ == "__main__":
    main()
