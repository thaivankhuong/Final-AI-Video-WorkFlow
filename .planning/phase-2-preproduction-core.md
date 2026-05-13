# Phase 2 - Preproduction Core

Status: completed
Goal:
Turn approved articles into editable scripts, TTS outputs, and reusable image/music assets.

## Implemented
- Script drafting workflow with revision history:
  - `POST /api/v1/scripts/drafts`
  - `GET /api/v1/scripts/drafts`
  - `POST /api/v1/scripts/drafts/{draft_id}/revisions`
- Summary-approval gating before script creation (article must be approved).
- TTS orchestration and artifact mapping:
  - `POST /api/v1/tts/renders`
  - `GET /api/v1/tts/renders`
- Image/music asset libraries with filtering and selection state:
  - `POST /api/v1/assets/images`
  - `POST /api/v1/assets/music`
  - `GET /api/v1/assets/images`
  - `GET /api/v1/assets/music`
  - `PATCH /api/v1/assets/{asset_id}/selection`
- Preproduction operator flow readiness endpoint:
  - `GET /api/v1/preproduction/operator-flow/{article_id}`

## Acceptance Check
- Only approved summaries can generate scripts: passed
- Script revisions are versioned and queryable: passed
- TTS outputs map to script revision and persist lifecycle metadata: passed
- Image/music metadata is queryable and selectable: passed
- Operator path from approved article to script/TTS/assets is visible and readiness-checkable: passed

## Verification
- `pytest tests/backend/test_phase2_to_phase4_workflow.py -q`
- `pytest tests/backend -q`

