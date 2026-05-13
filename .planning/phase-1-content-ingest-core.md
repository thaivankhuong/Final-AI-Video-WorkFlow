# Phase 1 - Content Ingest Core

Status: done
Goal:
Build the first usable platform slice for source control, crawl execution, article storage, summary review, and job tracking.

## Scope
In:
- Source CRUD
- Crawl run trigger and status tracking
- Article normalization and persistence
- Summary review workflow
- Provenance visibility
- Job logs and run history

Out:
- Script generation
- TTS
- Image/music libraries
- Scene creation
- Template assembly

## Tasks

### P1-T1 Backend skeleton and planning bootstrap
Status: done
Done:
- Added `.planning` roadmap files
- Created isolated implementation worktree
- Bootstrapped `backend/app`
- Added settings loader and health endpoint
- Added first backend tests and made them pass
- Added Alembic baseline

Remaining:
- None

Verification:
- `pytest tests/backend/test_database.py tests/backend/test_app.py tests/backend/test_settings.py tests/backend/test_alembic.py -q`

### P1-T2 Source management
Status: done
Done:
- Added `Source` SQLAlchemy model and API schemas
- Added create/list/update/disable source endpoints
- Added duplicate-name conflict handling
- Added API tests for source workflows

Verification:
- `pytest tests/backend/test_sources_api.py -q`

### P1-T3 Crawl run execution
Status: done
Done:
- Added `CrawlRun` model and migration
- Added trigger/list crawl run endpoints
- Added crawl runner boundary that wraps the existing daily AI news engine via subprocess
- Persisted crawl run status, timestamps, errors, and imported article counts

Verification:
- `pytest tests/backend/test_crawl_runs_api.py tests/backend/test_alembic.py -q`

### P1-T4 Article normalization and storage
Status: done
Done:
- Added `Article` model and migration
- Imported raw crawl bundle records into DB-backed article storage
- Deduped on article URL and updated existing article lineage on repeated crawl
- Added article list/detail endpoints for operator access

Verification:
- `pytest tests/backend/test_crawl_runs_api.py -q`

### P1-T5 Summary review workflow
Status: done
Goal:
- Let operator review crawled article summary quality before Phase 2

Done:
- `summary_reviews` table and migration
- Review state machine: `pending`, `approved`, `rejected`, `needs_edit`
- Review queue API ordered by highest-value recent articles
- Article detail enriched with latest review status

Verification:
- `pytest tests/backend -q`

### P1-T6 Job tracking and operator visibility
Status: done
Done:
- Added crawl run detail API for operator visibility
- Exposed source name, selected artifact timestamp, artifact file paths, and imported article list per run
- Exposed file-backed crawl log previews per run in the crawl run detail API

Verification:
- `pytest tests/backend -q`
