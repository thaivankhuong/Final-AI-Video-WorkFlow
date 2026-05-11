# DynamicV4 Content-Driven Video System Spec v1 - READY FOR IMPLEMENTATION

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a content-driven AI news video system where the actual coded architecture, page planning engine, Remotion components, and `DynamicV4` renderer are implemented by **Codex + GPT-5.4**, while **MMX** is limited to TTS and optional text or image assistance, and **Remotion** remains the final video rendering engine.

**Architecture:** The new system keeps the existing article → narration → TTS → render flow, but inserts a code-owned editorial planning layer that transforms story beats into validated page intents. `DynamicV4` is explicitly a coded Remotion renderer built on top of `page_plan.json` and `render_plan.json`; MMX may assist with narration and optional planning text, but does not own renderer behavior, schema design, or animation architecture.

**Tech Stack:** Python orchestration scripts, Codex + GPT-5.4 for system and renderer implementation, MMX for TTS and optional planning assistance, Remotion 4, React 18, TypeScript, JSON contracts, Windows-safe subprocess execution.

---

## 1. Final Responsibility Split

This section is now **locked**.

### 1.1 Codex + GPT-5.4
This is the **primary engineering stack**.

It owns:
- system architecture
- `page_plan.json` contract implementation
- `render_plan.json` compiler
- page planning heuristics and validation
- deterministic fallback logic
- `DynamicV4.tsx`, `DynamicV5.tsx`, `DynamicV6.tsx`
- Remotion page components
- animation systems
- transition logic
- caption rendering logic
- audio orchestration logic
- tests
- bug fixing
- optimization and refactoring

### 1.2 MMX
This is the **content-support layer**, not the renderer author.

It may own or assist with:
- TTS generation
- narration rewrite
- optional story-beat text hints
- optional headline shortening suggestions
- optional image generation if later integrated

It does **not** own:
- TypeScript renderer architecture
- Remotion component design
- page-type schema design
- transition engine design
- render-plan compiler design
- automated test strategy
- bug triage for the coded renderer system

### 1.3 Remotion
This is the **video execution engine**.

It owns:
- rendering pages on a real timeline
- transitions
- caption overlays
- voiceover/audio layering playback
- final composition rendering

Output target:
- `final{dd-mm-yyyy-hh--mm--ss}.mp4`
  or the same timestamp pattern adapted to the existing output structure

---

## 2. Product Goal

The current pipeline can render reliably, but it still behaves too much like a themed template system. The new goal is to make each video feel like it was *editorially constructed for that story*, while still being reusable and testable.

### Desired outcome
- stat-heavy stories look stat-heavy
- conflict-heavy stories feel adversarial and split
- quote-centered stories slow down and focus
- timeline stories unfold as progression
- endings land with a distinct takeaway instead of recycling a headline

### Non-goals for phase 1
- no free-form AI layout generation
- no hallucinated visual grammar from MMX
- no uncontrolled page-type explosion
- no breaking of the current stable render path

---

## 3. Core Principle

**The system renders by story grammar, not by skin template.**

That means:
- article → story beats
- story beats → `page_plan.json`
- `page_plan.json` → `render_plan.json`
- `render_plan.json` → coded Remotion page components

`DynamicV4` is therefore a **renderer on top of a planning contract**, not a one-off pretty template.

---

## 4. Revised Workflow

### End-to-end workflow
1. article ingestion
2. summary / narration rewrite
3. TTS via MMX
4. caption generation
5. code-owned story-beat planning
6. `page_plan.json` generation
7. `render_plan.json` compilation
8. Codex + GPT-5.4 implement/refine Remotion renderer system
9. Remotion renders final video
10. tests, QA, and bug review on the coded system

### Operational interpretation
- **MMX supplies content assets**
- **Codex + GPT-5.4 build the actual system**
- **Remotion executes the final video render**

---

## 5. Story Grammar Model

Each scene or segment must be interpreted by a code-owned editorial engine.

### Primary narrative roles
- `hook`
- `what_happened`
- `scale`
- `why_it_matters`
- `conflict`
- `quote`
- `timeline`
- `impact`
- `takeaway`

### Optional secondary roles
- `market_signal`
- `policy_shift`
- `product_reveal`
- `risk_alert`
- `comparison`
- `uncertainty`

### Rule
Every page must answer at least one of these questions:
- what happened?
- why should the viewer care?
- how big is this?
- who is in conflict?
- what is the strongest proof point?
- what is the broader implication?

If a page answers none of them, it is filler and should not exist.

---

## 6. Page Type Library for Phase 1

This set is **locked for phase 1**.

### `hook_blast`
Use for shocking or high-retention openers.
- big short headline
- one dominant emphasis phrase
- fast entry motion in first 0.5–1.0s
- optional impact SFX

### `stat_spotlight`
Use when a story hinges on one number or scale indicator.
- giant number
- unit label
- supporting interpretation
- bar / grid / strip / capacity style accent

### `comparison_split`
Use for tension or contrast.
- left vs right framing
- opposing labels
- short bullets only
- strong split transition

### `timeline_flow`
Use when chronology matters.
- milestone nodes
- active state highlight
- reveal synced to narration

### `quote_focus`
Use when authority or reaction centers on a quote.
- large quote excerpt
- source attribution
- lower motion density
- deliberate pace

### `explainer_stack`
Use for multi-point explanation.
- 3–4 stacked reasons or consequences
- progressive reveal
- strong “why this matters” use case

### `impact_matrix`
Use when multiple groups or systems are affected.
- stacked cards or 2x2 layout
- each block names stakeholder or consequence
- suitable for economics, policy, infrastructure

### `takeaway_punch`
Use for the ending.
- one strong conclusion line
- optional bigger-trend secondary line
- payoff animation

### Phase-1 limits
- max `1–3` pages per source scene
- target total `8–12` pages for a short video
- no extra page types until stability is proven

---

## 7. Internal Beat Choreography Rules

A page must not behave like a static card that only feels alive because captions move.

### Required internal beats
1. **activation beat**
   - background energizes
   - label / frame appears
2. **primary reveal**
   - headline / stat / quote enters
3. **support beat**
   - bullets / labels / chips appear
4. **meaning beat**
   - emphasis shifts to the most important word, number, or contrast
5. **exit prep**
   - transition state starts before the cut

### Motion rule
No page should remain visually unchanged for too long.
- first change should happen early
- the key fact must get its own emphasis moment
- exits should prepare the next page unless the cut is intentionally abrupt

### Motion energy enum
To avoid ambiguous planner output, motion energy is limited to:
- `low`
- `medium`
- `high`

---

## 8. Caption Strategy

The system must separate **spoken sync** from **editorial emphasis**.

### Layer A: spoken captions
- directly synced to TTS timing
- token or word highlighting supported
- chunked for mobile readability
- preserves whitespace-sensitive token formatting

### Layer B: editorial emphasis text
- not a verbatim copy of narration
- only key phrases, metrics, or punchlines
- may be uppercase, isolated, or chip-framed
- must fit layout constraints safely

### Locked rule
One text layer must not try to do both jobs.
- captions support listening
- emphasis text supports retention and clarity

---

## 9. Audio Strategy

Audio is structured into three layers.

### Required layers
1. `voiceover`
   - always primary and clear
2. `music_bed`
   - pacing and tension support
3. `semantic_sfx`
   - only on editorial beats

### SFX examples
- hook reveal → whoosh / impact
- stat reveal → tick / pulse / hit
- split change → switch
- quote reveal → subtle chime
- final takeaway → lift / resolve

### Audio rules
- music ducks under voice
- SFX align with page beats
- no random spam
- low-density or near-silent quote scenes are allowed if dramatically useful

---

## 10. Transition Strategy

Transitions must carry meaning, not just style.

### Semantic mapping
- `fade` → quote / reflection / summary
- `slide` → comparison / logic shift
- `wipe` → progression / replacement
- `overlay_flash` → shock / approval / escalation

### Rules
- transitions are page-type aware
- overlays may punctuate without shortening duration
- duration math must be included in total timing logic

---

## 11. Timing Model

The system keeps TTS timing as the foundation, but separates timing intent from final timeline resolution.

### Timing ownership
- `page_plan.json` owns **timing intent only**
- `render_plan.json` owns **final resolved timeline timing**

### Three timing layers
1. **voice timing**
   - absolute narration timing from TTS/captions
2. **page timing intent**
   - relative page-length hints and weights from the planner
3. **resolved render timing**
   - final `startMs`, `durationMs`, beat timing, and transition timing resolved by the render-plan compiler

### Rules
- child pages must fit inside source-scene timing envelopes
- visuals may lead speech slightly for anticipation
- visuals may hold after speech slightly for readability
- overlaps are allowed only when explicitly modeled
- planners suggest timing weight, but render compilers assign final durations

---

## 12. Data Contracts

### `page_plan.json`
This is the editorial-planner output.

It must **not** contain final `startMs` or final `durationMs`.

Each page object should contain at least:
- `pageId`
- `sourceSceneId`
- `narrativeRole`
- `pageType`
- `durationHintMs`
- `timingWeight`
- `headline`
- `subheadline`
- `supportingPoints[]`
- `keyStat`
- `quote`
- `visualEmphasis[]`
- `motionEnergy`
- `transitionHint`
- `captionMode`
- `confidence`
- `plannerSource`
- `mediaStrategy`
- `factSourceRefs[]`

#### `mediaStrategy`
Each page must declare how visual media should be sourced or composed.

```json
{
  "mediaStrategy": {
    "mode": "generated_image | stock_video | abstract_motion | text_only | icon_graphic",
    "assetPrompt": "",
    "requiredAssets": [],
    "fallbackMode": "abstract_motion",
    "reason": ""
  }
}
```

#### `factSourceRefs`
Each page must preserve grounding for important facts.

```json
{
  "factSourceRefs": [
    {
      "type": "stat | quote | claim",
      "text": "source sentence from article",
      "usedAs": "keyStat | quote | headline | supportingPoint"
    }
  ]
}
```

#### Planner timing fields
- `durationHintMs` = suggested page length before final resolution
- `timingWeight` = relative importance weight used by the render-plan compiler

### `render_plan.json`
This is the renderer-facing contract.

It owns final resolved timing and execution details.

It should contain:
- resolved pages in timeline order
- final `startMs`
- final `durationMs`
- internal beat timing
- transition timing
- page-safe normalized text
- theme assignments
- motion presets
- transition presets
- caption groups
- background directives
- audio cues
- media asset resolution results

### Compatibility note
The current scene-based artifacts remain during migration.
- `scene_plan.json` stays
- current render path stays
- new page path is added beside it

---

## 13. Planner Ownership Model

This section is now **explicitly code-owned**.

### The coded planner must own
- page taxonomy
- validation rules
- fallback logic
- text-length enforcement
- page splitting policy
- planner normalization
- media strategy normalization
- fact grounding enforcement
- render-plan compilation inputs

### MMX may optionally assist with
- narration phrasing
- headline simplification hints
- story-beat text suggestions

### MMX must not own
- page taxonomy
- planner validation
- layout decisions outside allowed schema
- transition system design
- renderer logic

### Correct hierarchy
1. code-defined page taxonomy
2. code-defined validation rules
3. code-defined fallback logic
4. optional MMX text suggestions
5. code-defined compiler into render instructions

---

## 14. Deterministic Fallback is Mandatory

The system must survive weak or missing MMX planning assistance.

### If MMX assistance fails or is absent
The coded pipeline must still generate valid `page_plan.json`.

### Fallback triggers
- invalid MMX output
- unknown `pageType`
- missing required media strategy
- missing required fact grounding for `keyStat` or `quote`
- text overflow that cannot be normalized safely
- malformed planner structure

### Fallback signals
- strong statistic → `stat_spotlight`
- quote present → `quote_focus`
- opposing entities / adversarial framing → `comparison_split`
- chronology markers → `timeline_flow`
- many consequences / stakeholders → `impact_matrix` or `explainer_stack`
- otherwise use position-aware defaults such as `hook_blast` or `takeaway_punch`

This is a locked requirement.

---

## 15. Text-Length Constraints

These constraints are phase-1 guardrails.

### Word-shape targets
#### Headline
- target: `4–8` words

#### Subheadline
- target: `10–16` words

#### Supporting bullets
- `2–4` bullets max
- each bullet target: `3–8` words

### Hard character limits
- headline max: `52` chars
- subheadline max: `110` chars
- bullet max: `60` chars
- quote max: `160` chars
- `visualEmphasis` max: `32` chars per item

### Rule
If suggested text exceeds layout-safe limits, the coded normalizer must shorten or reshape it before rendering.
If text still fails hard limits after normalization, the page must reject or trigger deterministic fallback.

---

## 16. Validation Rules

These rules are required for `page_plan` acceptance.

### Schema rules
- `page_plan.json` must not include final `startMs` or final `durationMs`
- `durationHintMs` must be present and valid
- `timingWeight` must be present and valid
- `mediaStrategy` is required
- unknown `pageType` must reject or fallback

### Fact-grounding rules
- if `keyStat` exists, `factSourceRefs` must include at least one `type=stat`
- if `quote` exists, `factSourceRefs` must include at least one `type=quote`
- unsupported or ungrounded claims should reject or fallback

### MMX and fallback rules
- invalid MMX output must trigger deterministic fallback
- malformed planner text must not reach renderer unchanged

### Text normalization rules
- text overflow must normalize first
- if normalized text still exceeds hard limits, reject or fallback

---

## 17. Remotion Renderer Architecture

`DynamicV4` is a **coded production renderer**, not a speculative model output.

### Target structure
- `DailyAiNewsDynamicV4.tsx`
- `PageRendererRegistry.ts`
- `PageSequence.tsx`
- `CaptionOverlay.tsx`
- `BackgroundSystem.tsx`
- `TransitionSystem.tsx`
- page components folder:
  - `HookBlastPage.tsx`
  - `StatSpotlightPage.tsx`
  - `ComparisonSplitPage.tsx`
  - `TimelineFlowPage.tsx`
  - `QuoteFocusPage.tsx`
  - `ExplainerStackPage.tsx`
  - `ImpactMatrixPage.tsx`
  - `TakeawayPunchPage.tsx`
- shared primitives folder:
  - `AnimatedHeadline.tsx`
  - `MetricChip.tsx`
  - `SignalBars.tsx`
  - `SectionLabel.tsx`
  - `PageFrame.tsx`

### Renderer responsibilities
- map page types to components
- honor internal page choreography
- render caption layers cleanly
- apply transition metadata
- render layered audio
- preserve stable file-based props flow on Windows

### Strategic value
This component library becomes the durable asset that evolves into:
- `DynamicV4` = balanced viral editorial
- `DynamicV5` = more aggressive viral
- `DynamicV6` = premium cinematic clean

---

## 18. Files and Modules to Change

### Python orchestration
- Modify: `scripts/02_build_scene_plan.py`
- Modify: `scripts/05_build_visual_manifest.py`
- Modify: `scripts/07_build_master_timeline.py` if needed
- Modify: `scripts/09_render_video.py`
- Modify: `scripts/pipeline_common.py`
- Create: `scripts/scene_planner/page_plan.py`
- Create: `scripts/scene_planner/page_plan_validate.py`
- Modify: `scripts/scene_planner/mmx_prompt.py` only for optional text-support hooks, not ownership of planning logic

### Remotion
- Modify: `tools/remotion/src/types.ts`
- Modify: `tools/remotion/src/Root.tsx` if needed
- Create: `tools/remotion/src/compositions/DailyAiNewsDynamicV4.tsx`
- Create: `tools/remotion/src/compositions/pages/*`
- Create: `tools/remotion/src/compositions/primitives/*`
- Modify: `tools/remotion/src/compositions/registry.ts`

### Tests
- Create: `tests/test_page_plan.py`
- Create: `tests/test_render_plan.py`
- extend existing tests only where boundaries already match

---

## 19. Implementation Phases

### Phase 1A — coded planning foundation
Owned by Codex + GPT-5.4:
- `page_plan` schema
- validator
- deterministic fallback
- text normalization
- page splitting policy
- media strategy schema
- fact grounding schema

MMX optional support:
- text rewrite suggestions
- headline simplification hints

### Phase 1B — coded render-plan foundation
Owned by Codex + GPT-5.4:
- `render_plan` compiler
- resolved timing assignment
- beat timing and transition timing
- caption-group construction
- audio cue directives
- prop generation for Remotion

### Phase 1C — coded renderer foundation
Owned by Codex + GPT-5.4:
- shared primitives
- page component library
- caption separation system
- motion system
- transition system
- audio orchestration

### Phase 1D — `DynamicV4`
Owned by Codex + GPT-5.4:
- build `DailyAiNewsDynamicV4.tsx`
- register composition
- validate stability

Remotion:
- render real output videos

---

## 20. Success Criteria

The system is successful when:
- two unrelated articles produce clearly different page sequences
- the same story facts remain accurate end-to-end
- stat scenes feel different from quote scenes and conflict scenes
- no page feels like a generic filler card
- captions remain readable on mobile
- render stays stable on Windows
- MMX assistance can fail without collapsing the coded render path
- `DynamicV4` is materially more content-expressive than V2/V3

---

## 21. Risks and Guardrails

### Risks
- over-complex planner output causing brittle rendering
- text overflow from generated copy
- transition math breaking timing continuity
- hidden dependency on MMX planning quality
- motion density hurting readability or render speed

### Guardrails
- fixed phase-1 page taxonomy
- motion energy enum only
- hard text-length caps
- deterministic fallback always available
- page-count constraints
- legacy render path retained during migration

---

## 22. Implementation Order Constraint

This is now locked:

### Do not start `DynamicV4` until these are stable
- `page_plan.json` contract
- `render_plan.json` contract
- validation rules
- fallback behavior
- text-length constraints
- media strategy contract
- fact-grounding contract

If these are not stable, building `DynamicV4` early will recreate the same template trap as V2/V3.

---

## 23. Task 1: Planner Contract Only

This is the **next task and only approved implementation scope**.

### Files
- Create: `scripts/scene_planner/page_plan.py`
- Create: `scripts/scene_planner/page_plan_validate.py`
- Create: `tests/test_page_plan.py`

### Task 1 test coverage requirements
`tests/test_page_plan.py` must cover:
- `page_plan` does not allow final `startMs` / `durationMs`
- `durationHintMs` and `timingWeight` validation
- `mediaStrategy` required
- `factSourceRefs` required for `keyStat`
- `factSourceRefs` required for `quote`
- hard character limit enforcement
- invalid `pageType` triggers fallback
- invalid MMX output triggers deterministic fallback
- text overflow normalizes first, then rejects/fallbacks if still invalid

### Task 1 execution steps
**Step 1: Write the failing test**
- define fixtures for valid pages and invalid planner cases

**Step 2: Run test to verify it fails**
- Run: `python -m unittest tests.test_page_plan -v`
- Expected: FAIL because page plan module does not exist yet

**Step 3: Write minimal implementation**
- add schema constants, normalization helpers, fallback helpers, and validation functions

**Step 4: Run test to verify it passes**
- Run: `python -m unittest tests.test_page_plan -v`
- Expected: PASS

**Step 5: Commit**
- Commit message: `feat: add page plan schema and validation`

### Out of scope for Task 1
- no `DynamicV4` code
- no Remotion page components
- no renderer integration
- no final render-path wiring

---

## 24. Later Tasks After Task 1

### Task 2
- coded planner + deterministic fallback implementation

### Task 3
- `render_plan.json` compiler

### Task 4
- Remotion contract extensions

### Task 5
- shared page primitives

### Task 6
- `DynamicV4`

### Task 7
- pipeline render-path integration

### Task 8
- validation with real stories

---

## 25. Verification Commands

### Python
- `python -m unittest tests.test_page_plan -v`
- `python -m unittest tests.test_render_plan -v`
- `python -m unittest tests.test_narration_rewrite -v`

### Remotion
- `npm run compositions`
- optional still check when available: `npx remotion still DailyAiNewsDynamicV4 --frame=30 --scale=0.25`

### Manual validation
- run full workflow for at least 3 different story shapes
- inspect `page_plan.json`, `render_plan.json`, and final `mp4`
- verify MMX issues do not break the coded render path

---

## 26. Final Locked Decision Before Execution

This spec is final only if the following statement is accepted:

> **Codex + GPT-5.4 build the system and the Dynamic renderer family. MMX supplies TTS and optional text/image assistance. Remotion renders the real video.**
