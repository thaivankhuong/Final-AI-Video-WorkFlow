# Next Steps

Last updated
- 2026-05-12 11:08 +07

## Current active step
1. Stabilize the new workflow run orchestration and step-board UI as the primary workflow surface.
   - Goal: operator can create a run, choose step 0 mode, edit step config/input, and execute step-by-step from UI.
2. Keep the verified `mmx_editorial` sample path intact while the new workflow orchestration replaces the old runner surface.

## Why this is the next step
- The backend now exposes `/api/v1/workflow-runs`, `/api/v1/workflow-presets`, and `/api/v1/workflow-sources`.
- Workflow Studio now renders visible pipeline steps with editable step config and input data.
- The old full-workflow button is no longer sufficient for the desired operator experience.
- `mmx_editorial` sample quality remains a protected checkpoint and should not be regressed while the orchestration UI is being refined.

## Exact resume flow for next session
1. Read `.planning/CURRENT.md`
2. Start the local API/UI on `development`
3. Open `/ui/workflow-studio`
4. Create a workflow run and verify step 0 -> step 2 execution through the new step board
5. Continue replacing remaining legacy direct controls with workflow-run-native interactions

## Priority order

### Priority 1 - Review actual quality
1. Review `final12-05-2026-10-28-44.mp4`
2. Compare rendered pacing and headlines against `scene_plan.json`
3. Note whether MMX primary path improved editorial quality enough to keep

### Priority 2 - Decide the next product slice
4. If deterministic page fallback is acceptable:
   - shift to artifact/log preview or review actions instead of more parser work
5. If `logs/mmx_planner/page-plan__parse-error.txt` still matters:
   - harden MMX page-plan output the same way

### Priority 3 - Preserve the current checkpoint
6. Keep sample `2026-05-11` as the verified MMX-primary checkpoint
7. Do not regress `planner.type = mmx_editorial` on this sample without rerunning downstream verification
8. Build future operator views on top of `/api/v1/preproduction-runs` and `/api/v1/preproduction-runs/{date}/{run_stem}`
9. Preserve `/ui/preproduction-runs` as the current operator entry point

## Definition of done for the current milestone
- `scene_plan.json` for sample `2026-05-11` has `planner.type = mmx_editorial`
- downstream artifacts rebuild cleanly
- fresh render completes for the same sample
- backend preproduction visibility exists for UI consumption
- first operator web UI exists for this backend slice and shows richer read-only detail
- residual risks are captured in `PROGRESS.md`

## If there is only time for one thing tomorrow
- Review the new render and then decide whether the next slice is artifact/log preview in the UI or more MMX page-plan hardening.
