# Workflow Benchmark & Verification

## Quick Start (Speed Mode)
```bash
python run_full_workflow.py --date 2026-05-11 --planner heuristic
```

Expected total time with improvements: **< 15 minutes** for 4-segment video.

## What Changed for Speed
1. Default planner = heuristic (no LLM calls in step 02)
2. Step 03 TTS runs in parallel (ThreadPoolExecutor, 4 workers)
3. mmx calls have 180s timeout + 2 retries (no more indefinite hangs)
4. Timing printed after every step
5. --from-step resume supported
6. All outputs consolidated under `output/daily-ai-news/{date}/{runStem}/`

## How to Measure
Run the command above and copy the [timing] lines into this file.

Example output:
```
[timing] Phase 1: Daily AI news intake finished in 185.3s
[timing] Phase 2: scripts/01_build_video_input.py --date 2026-05-11 --planner heuristic finished in 1.2s
[timing] Phase 2: scripts/02_build_scene_plan.py --date 2026-05-11 --planner heuristic finished in 2.1s
...
```

## Verification Checklist
- [ ] heuristic run completes without mmx calls in step 02
- [ ] TTS files appear faster than before (parallel)
- [ ] No hanging on slow mmx responses
- [ ] resume with --from-step=5 skips first 4 steps if outputs exist
- [ ] final.mp4 + all artifacts live in one folder: output/daily-ai-news/...

## Future (Phase 2 full)
- DAG parallel execution for steps 05+06
- Batched mmx prompts (reduce LLM roundtrips)
- Central config/pipeline.yaml

Last updated: 2026-05-11
