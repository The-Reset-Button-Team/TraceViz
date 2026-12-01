# REVIEW — TraceViz Fork Reality rebuild

Branch: `feat/fork-and-break` (never pushed; `main` untouched by this work).
Base: `main` at `da5853b`.
Contract: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/vta-spec.md` (v1.2), `docs/DESIGN.md`,
`docs/ORCHESTRATION.md`, `docs/research/README.md`.

## What was built per phase

### Phase 0 — adoption, audit, scaffold
- Installed the v1.2 contract pack: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/vta-spec.md`,
  `docs/DESIGN.md`, `docs/ORCHESTRATION.md`, `docs/research/**`, 11 agents, 4 skills, 4 Node hooks,
  `.claude/settings.json`.
- Moved old contract files to `docs/legacy/` and colliding agents/skills/settings to
  `.claude/legacy/` with `git mv` (nothing deleted).
- Wrote `docs/REPO_STATE.md` (audit) and `docs/HANDOFF.md` (ambiguities + phase handoffs).
- Added a root Vite app, `src/vta/types.ts`, `src/packs/types.ts`, `tsconfig.web.json`,
  `scripts/lint.mjs`, `scripts/shoot.mjs`, and the `dev/build/test/typecheck/lint/shoot` scripts.
- Gate: typecheck green; old suite 273 tests green.

### Phase 1 — engine lanes (parallel worktrees)
- **vta-core**: `src/vta` — canonical JSON/SHA-256, immutable reducer with pack plug-ins,
  independent oracles, staged validator, checkpointed `stateAt`, `firstDivergence`, trust types.
- **lang-author**: `src/lang` — TraceScript lexer/parser, explicit-stack resumable interpreter,
  builtins, call/return events, limits, `for … in` extension, null-prototype environments.
- **pack-author**: `src/packs` — arrays, linked list, stack/queue, graph packs with read-only
  builtins, reducers, independent oracles, TraceScript programs/notes; `soon` pack summaries;
  offline `src/library` search; `src/draft` stub.
- **validator-tester**: `tests/**` — fuzz, determinism, replay, oracle, parser, limits, packs,
  library, narration, mutation sweep, edge cases, fork tests.
- **primitives-builder**: `src/render` — primitives, event→recipe table, memoized templates,
  recursion visuals, scene diff, two-lane stage, divergence mark.
- **feedback-engineer**: `src/narration`, `src/learn` — one-line narration templates, prediction,
  attempt log, weak-concept summary.
- **research-librarian**: verified the paper list (25 resolved, ALGOGEN added as #26; preprints and
  remaining gaps marked honestly).
- Merge order followed; cross-lane integration fixes landed (reducer opt-in, `arr`/`array`
  aliases, call-depth convention, payload schema, `runChecks` pack options).
- Gate: typecheck, 639 tests, lint green.

### Phase 2 — fork engine
- `src/fork`: immutable run tree, data/decision/code forks, baseline lanes, pruning (cap 4),
  deterministic N=50 checks with shrink, failure explanations, never-upgrade trust labels.
- Fork contract suite activated: 12 tests; no todos.
- Gate: 634 tests, typecheck green.

### Phase 3 — Welcome + Workbench
- `src/app`: semantic light/dark tokens, Claude-style Welcome (search, chips, disabled `soon`,
  honest none-state), Workbench (CodeMirror TraceScript editor, two-lane stage, split timeline,
  fork popover + prediction, Break-the-Code, narration bar, recursion strip, inspector, theme,
  keyboard, ARIA live, compact sheets).
- Gate: Welcome→Workbench verified for arrays, linked list, stack/queue and graph, each with a
  non-empty step narration and rendered SVG; unsupported query shows the honest none-state.

### Phase 4 — red-team + design review
- Red-team: 134 tests, ~831 attack invocations, 650 mutants × 200 inputs (130,000 executions).
  Fixed every escape except the accepted replay-equivalence limitation.
- Design review: 17 concrete failures reported (stack/queue lane, linked-list clipping, narration
  operands, highlight, edge contrast, SVG text contrast, aria-prohibited-attr, badge truncation,
  zero-evidence label, failure step context, recursion/lane overlap, focus ring, off-grid gaps,
  radius, inspector noise, generic prediction).

### Phase 5 — fixes + rerun
- All 17 design fails fixed across owner lanes.
- Red-team escapes fixed (trace ids/hash/steps, schema payloads, call depth, array mark bounds,
  `__proto__` clone, sandbox identifiers, fork pin-all, `runChecks` options/shuffle, validation-aware
  labels). The remaining 3 are documented replay-vs-program-equivalence limits.
- Red-team promoted the fixed `it.fails` cases; final suite green.

## Pre-existing files touched or moved

Moved with `git mv` in Phase 0:
- `CLAUDE.md` → `docs/legacy/CLAUDE.v1.md`
- `docs/DESIGN.md` → `docs/legacy/DESIGN.v1.md`
- `docs/vta-spec.md` → `docs/legacy/vta-spec.v1.0.md`
- `.claude/agents/{validator-tester,red-team,design-reviewer}.md` → `.claude/legacy/agents/*.v1.md`
- `.claude/settings.json` → `.claude/legacy/settings.v1.json`
- `.claude/skills/design-check/SKILL.md` → `.claude/legacy/skills/design-check/SKILL.v1.md`

Modified:
- `package.json`, `vitest.config.ts`, `.gitignore`, `pnpm-lock.yaml` (scripts/deps/includes).
- `.claude/agents/*.md` (removed the unusable `model: sonnet` pin so pack agents inherit the
  session model).
- `Dockerfile.web` (now builds the root app; `build:web` also points at the root app).
- `tests/fork/fork.test.ts` (fork-engineer updated 4 step expectations to 1-based; reported).
- `tests/red-team/{sandbox,ui-trust}.test.ts` (stage-ui promoted E9-E11/E26; reported).

Not moved: `apps/web`, `packages/**`, `apps/api`, old `e2e/`, `archive/` remain in place
(the user stopped the planned `apps/web` → `src/legacy/apps-web` move). `apps/web` is therefore
listed as legacy in `docs/REPO_STATE.md` and is no longer what `build:web` builds.

## Test and typecheck results (final, main workspace)

```text
corepack pnpm typecheck   pass (root, tsconfig.web, apps/web, apps/api)
corepack pnpm test        pass — 62 files, 803 tests
npm run lint              pass — design/architecture scan + tsc
corepack pnpm build:web   pass (Vite chunk-size warning only)
corepack pnpm benchmark   PASS — fidelity 9/9, corruption 135/135 cells, latency 9/9
docker compose config -q  pass (images not built: Docker daemon was not running)
```

Welcome/Workbench gate: arrays, linked list, stack/queue and graph open from the Welcome page with
narration; unsupported query shows the honest none-state; no console errors.

## Red-team output

`tests/red-team/ESCAPES.md`:
- 134 red-team tests: 131 safe assertions + 3 accepted escapes.
- ~831 distinct attacks; 650 mutants on 200 inputs each = 130,000 mutant executions.
- **Remaining escapes (accepted limitation): E1 delete a state-neutral `compare`, E2 duplicate a
  state-neutral `compare`, E3 duplicate `not_found`.** Replay validates state transitions, not
  program equivalence; a neutral event can be removed/duplicated and still replay to the declared
  final state. Documented for vta-core; no integrity escape remains (seq, ids, counts, hashes,
  pre-states, limits all checked).

## Design-review output

First pass: 17 fails (listed in Phase 4 above), all fixed. The second-pass reviewer was stopped by
the user mid-run, so the orchestrator re-verified the fixes directly:
- stack/queue lane populated and filtered inspector — screenshots;
- linked-list all nodes visible, no clipping — screenshot;
- narration uses operand values (`Compare a[2]=5 with a[3]=2`) and cells/pointers highlight — screenshot;
- graph edges visible; graph/light+dark axe **0 serious/critical** — verified script;
- CodeMirror focus ring computed `solid 2px` — verified script;
- fork prediction renders “Will it still sort?” after Continue — verified script;
- badge step-first/wrap, zero-evidence neutral label, 1-based failure context — stage-ui DOM + code;
- recursion/lane overlap, grid gaps, radius — primitives report + code.
Axe: 0 serious/critical on welcome/workbench light+dark (graph re-checked after the role fix).

## Known limitations

- E1–E3 above: replay verification is not program equivalence.
- The second design-review pass was interrupted; verification is the orchestrator's evidence list,
  not a fresh independent reviewer.
- Spec array limit is 32 while DESIGN mentions 48-element runs; the UI uses the stricter 32.
- `apps/web` (old practice lab) remains in place as legacy; the new app is the root `src/` app.
- `npm run lint` is the pack's design/architecture scan plus `tsc`; no ESLint dependency.
- Docker images were not built (daemon off); `docker compose config` validates.
- LLM drafting is the documented `{ status: "unavailable" }` stub; everything is offline.
- Research: PVLS identity and SJR quartiles remain unverified; preprints are marked.
- Build emits a Vite chunk-size warning (CodeMirror); no runtime error.

## Review commands

```bash
git log --oneline main..HEAD
git diff --stat main..HEAD
git diff main..HEAD -- docs/REPO_STATE.md docs/HANDOFF.md REVIEW.md
npm run test && npm run typecheck && npm run lint
npm run shoot   # screenshots in .artifacts/screens/
```

---

## Cinema addendum — interactive Manim video (P0–P7)

Added after the core rebuild, on the same branch, without changing the trace authority.

### Built
- **Contract**: `docs/CINEMA.md`, `src/cinema/types.ts` (`CinemaScript`, segments, manifests,
  jobs, telemetry), feature flags (Cinema on by default, offline fallback).
- **P1 TS core** (`src/cinema/`): `script.ts` (SceneView/recipe/narration frames from a validated
  run), `segments.ts` (10 events / 5000 ms), `keys.ts` (content-addressed SHA-256), `clock.ts`
  (semantic master clock, 0.5/1/1.5/2, 100 ms resync), `client.ts`, `export.ts`, `telemetry.ts`,
  and tests.
- **P2/P3 renderer** (`renderer/`): FastAPI service, Pydantic-mirrored CinemaScript, deterministic
  30 fps timing/recipes, ArrayRow/LinkedList/StackQueue/Graph scenes, Pillow fallback and ManimCE
  backend (OpenGL/EGL when `CINEMA_GPU=1`), ffmpeg with NVENC→libx264 fallback, content-addressed
  cache + LRU/TTL/pinning, export stitching/title/chapters/divergence/VTT, 53 pytest tests,
  `Dockerfile.render`, and a `cinema` compose profile.
- **P4 UI** (`src/app/CinemaPane.tsx`, `cinema-session.ts`): side-by-side SVG + two video rails,
  shared play/pause/seek/speed, simultaneous start after first segments, preloaded segment swap,
  divergence callout/chapter, export buttons (baseline/challenger/side-by-side), captions,
  offline/queued/rendering/error states, compact tabs, study bar/panel mounting.
- **P6 study harness** (`src/study/`): local-first consent, 4 arms (`text`, `svg`,
  `cinema_passive`, `cinema_interactive`), block-8 seeded randomization, pre/post/delayed fixed
  item bank, pseudonymous event log, JSON/CSV export, metrics; enabled via `VITE_STUDY_MODE` or
  `?study=1` for local review.
- **Research** (`docs/research/cinema.md`, novelty N6, evidence note 11): claims, closest prior
  work, metrics, 4-arm study plan; targets separated from results.
- **Data-fork fix**: forks now preserve the parent prefix up to the nearest checkpoint (a
  synthetic `write` at the checkpoint keeps replay/stateAt valid), so Cinema really reuses the
  rendered prefix instead of rewriting history from seq 0.

### Verified (observed)
- `corepack pnpm test` — **920 tests, 76 files**; `typecheck`, `lint`, `build:web` green.
- `python -m pytest -q renderer/tests` — **53 passed**.
- `docker compose --profile cinema config` — valid.
- Live end-to-end (Pillow fallback, local service):
  - side-by-side Cinema online, both rails ready, **playing pair time spread 0.000 s**;
  - 2× speed applied to both videos;
  - fork at step 12 → challenger ready, **divergence callout present**, **5/5 pre-fork segment
    keys reused** in the TS prefix test;
  - export side-by-side downloaded: `traceviz-cinema-side-by-side.mp4`, **2560×720 H.264,
    7.5 s**, no console/page errors;
  - study bar + panel open with consent; screenshots `cinema-online.png`,
    `cinema-online-fork.png`, `study-panel.png`, `.artifacts/cinema-export.mp4`.
- Renderer hardware check (by lane): RTX 5070 Ti present; a real `h264_nvenc` probe encoded
  successfully; Manim itself is not installed locally, so the Pillow backend produced the
  review videos.

### Cinema limitations
- ManimCE backend is implemented but **not exercised locally** (Pillow fallback was used); build
  `Dockerfile.render` with `INSTALL_MANIM=1` to run it. Manim GPU/OpenGL output can vary by driver;
  pixel goldens are CPU/llvmpipe only.
- Segment swap can have a boundary frame gap on slow devices; the UI preloads and swaps on frame
  callbacks, but the dropped-frame metric is the honest check.
- Data-fork postcondition validation has a documented consequence: the synthetic checkpoint
  `write` keeps replay valid, but the arrays oracle replays from the edited input, so a what-if
  fork may not be treated as learner-code evidence. The UI shows "Reference code, edited input".
- Video is a presenter: the SVG inspector and trust label remain authoritative.
- Study harness is local-first; central sync to the legacy API is a later adapter.
- The service cache stores a draw-hash; caches written before the hash fix must be swept.
- HLS/fMP4 continuous playback is not implemented (per-segment MP4 is the interactive path).
