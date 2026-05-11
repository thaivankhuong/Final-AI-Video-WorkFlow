import argparse
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
import json


def load_json_if_exists(path: Path):
    try:
        if path.exists():
            return json.loads(path.read_text(encoding='utf-8'))
    except Exception:
        return None
    return None


def run_step(command: list[str], label: str) -> None:
    print("\n" + "=" * 70)
    print(f"{label}")
    print("=" * 70)
    start = time.perf_counter()
    result = subprocess.run(command)
    elapsed = time.perf_counter() - start
    print(f"[timing] {label} finished in {elapsed:.1f}s")
    if result.returncode != 0:
        print(f"\n[!] Workflow failed at: {label}")
        sys.exit(result.returncode)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run the daily AI video workflow from news intake to final MP4."
    )
    parser.add_argument(
        "--date",
        help="Target date in YYYY-MM-DD format. Defaults to today.",
    )
    parser.add_argument(
        "--planner",
        choices=["heuristic", "mmx_editorial"],
        default="heuristic",
        help="Scene planner mode for step 02. 'heuristic' = fast rule-based (default), 'mmx_editorial' = full AI quality.",
    )
    parser.add_argument(
        "--from-step",
        type=int,
        default=0,
        help="Resume from this Phase 2 step index (0 = start from 01). Skips earlier steps if their key outputs exist.",
    )
    args = parser.parse_args()

    date = args.date or datetime.now().strftime("%Y-%m-%d")
    python = sys.executable

    phase_two_scripts = [
        "scripts/01_build_video_input.py",
        "scripts/02_build_scene_plan.py",
        "scripts/03_generate_tts.py",
        "scripts/04_build_caption_timeline.py",
        "scripts/05_build_visual_manifest.py",
        "scripts/06_select_audio_assets.py",
        "scripts/07_build_master_timeline.py",
        "scripts/08_generate_remotion_renderer.py",
        "scripts/09_render_video.py",
    ]

    # Key output files used to decide if a step can be skipped on resume
    key_outputs = {
        "scripts/01_build_video_input.py": "video_input.json",
        "scripts/02_build_scene_plan.py": "scene_plan.json",
        "scripts/03_generate_tts.py": "tts_manifest.json",
        "scripts/04_build_caption_timeline.py": "caption_timeline.json",
        "scripts/05_build_visual_manifest.py": "visual_manifest.json",
        "scripts/06_select_audio_assets.py": "selected_audio_plan.json",
        "scripts/07_build_master_timeline.py": "master_timeline.json",
        "scripts/08_generate_remotion_renderer.py": "DailyAiNews.tsx",
        "scripts/09_render_video.py": "final.mp4",
    }

    print(f"[workflow] Starting full workflow for date: {date} (from-step={args.from_step})")

    # Phase 1 always runs (cheap idempotent)
    run_step(
        [python, "-m", "content.scripts.daily_ai_news"],
        "Phase 1: Daily AI news intake",
    )

    for idx, script in enumerate(phase_two_scripts, start=1):
        if idx < args.from_step:
            print(f"[skip] {script} (before from-step={args.from_step})")
            continue

        # Check if key output already exists -> skip (best effort, non-fatal)
        key_file = key_outputs.get(script)
        if key_file and args.from_step > 0:
            try:
                # Manually construct path without importing pipeline_common at top level
                latest = load_json_if_exists(Path('content/scripts/daily-ai-news') / date / 'latest-run.json')
                if latest:
                    run_stem = latest.get('runStem')
                    if run_stem:
                        run_dir = Path('output/daily-ai-news') / date / run_stem
                        if (run_dir / key_file).exists():
                            print(f"[skip] {script} (key output {key_file} exists)")
                            continue
            except Exception:
                pass  # just run the step if anything fails

        cmd = [python, script, "--date", date]
        if script == "scripts/02_build_scene_plan.py":
            cmd.extend(["--planner", args.planner])
        run_step(
            cmd,
            f"Phase 2: {script} --date {date} --planner {args.planner if script == 'scripts/02_build_scene_plan.py' else 'default'}",
        )

    print("\n[OK] WORKFLOW COMPLETED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
