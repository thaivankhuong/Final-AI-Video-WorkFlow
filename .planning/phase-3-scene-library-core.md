# Phase 3 - Scene Library Core

Status: completed
Goal:
Create reusable scene assets that can be previewed, reviewed, stored, and later assembled.

## Implemented
- Scene draft + lineage model:
  - `POST /api/v1/scenes/drafts`
  - `GET /api/v1/scenes/drafts`
- Scene revision persistence for HTML + render-spec:
  - `POST /api/v1/scenes/drafts/{draft_id}/revisions`
- Scene preview workflow with success/failure visibility:
  - `POST /api/v1/scenes/drafts/{draft_id}/previews`
- Approval/rejection flow and accepted scene library:
  - `POST /api/v1/scenes/drafts/{draft_id}/decision`
  - `GET /api/v1/scenes/accepted`

## Acceptance Check
- Scene draft and accepted states exist: passed
- Source lineage and revisioning are preserved: passed
- Preview outcomes are attached and visible: passed
- Accepted scenes are queryable for reuse: passed

## Verification
- `pytest tests/backend/test_phase2_to_phase4_workflow.py -q`
- `pytest tests/backend -q`

