# AI Video Platform Roadmap

## Vision
Build an internal platform to control the full workflow:
crawl sources -> review summaries -> generate scripts -> generate TTS -> manage image/music libraries -> build and review scenes -> store reusable scenes -> assemble templates -> render videos.

## Architecture Direction
- Backend-first Python platform
- Postgres for workflow metadata and persistence
- Existing Python scripts and Remotion pipeline wrapped as the first execution engine
- Article-centric lineage across all downstream outputs

## Phase Overview

### Phase 1: Content Ingest Core
Status: completed
Goal:
- Control crawl sources from UI
- Run crawl jobs
- Review crawled content and summary quality
- Persist source, run, article, summary-review data

Deliverables:
- Source management
- Crawl run orchestration
- Article normalization and storage
- Summary review workflow
- Job tracking

Dependencies:
- Postgres schema baseline
- Backend skeleton
- Job execution boundary

### Phase 2: Preproduction Core
Status: completed
Goal:
- Turn approved articles into script and TTS outputs
- Build image and music libraries
- Provide UI controls for preproduction steps

### Phase 3: Scene Library Core
Status: completed
Goal:
- Create, preview, review, and store reusable scenes

### Phase 4: Template And Video Assembly
Status: completed
Goal:
- Compose accepted scenes into reusable templates and final videos

## Global Rules
- Only one active phase at a time
- Each phase must end in a usable software checkpoint
- Each task must have acceptance criteria and verification
- Every session must update CURRENT.md and one daily note

## Current Progress Snapshot
- Phase 1:
  - P1-T1 Backend skeleton and planning bootstrap: done
  - P1-T2 Source management: done
  - P1-T3 Crawl run execution: done
  - P1-T4 Article normalization and storage: done
  - P1-T5 Summary review workflow: done
  - P1-T6 Job tracking and operator visibility: done
- Phase 2: done
- Phase 3: done
- Phase 4: done

## Resume Protocol
When resuming work tomorrow:
1. Open repository root on `development`
2. Read `.planning/CURRENT.md`
3. Read `.planning/PROGRESS.md`
4. Continue with post-Phase-4 UX refinement or Phase 5 planning
