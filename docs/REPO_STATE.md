# REPO_STATE — audit before the Fork Reality rebuild

Written in Phase 0 on branch `feat/fork-and-break`. This file records what existed before
the rebuild, what is reused, what was moved, and what must not be touched.

## Source of the new contract

The v1.2 contract arrived in the untracked `TraceViz-claude-pack.zip` and is now installed:
`CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/vta-spec.md` (v1.2), `docs/DESIGN.md`,
`docs/ORCHESTRATION.md`, `docs/research/**`, 11 agents, 4 skills, 4 Node hooks and
`.claude/settings.json`. The zip itself stays untracked and is ignored.

## Stack and tooling (pre-existing)

| Item | Value |
|---|---|
| Package manager | pnpm 10.12.1 via Corepack (do **not** use npm/yarn for installs) |
| Node | `>=22` (local shell reported Node 24; CI uses 22) |
| Language | TypeScript 5.7, strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, Bundler resolution |
| Workspaces | `packages/*` and `apps/*` only — a new root `src/` is outside the workspace globs |
| Existing web | React 19 + Vite 6 + Tailwind 4 in `apps/web` (no root Vite app before this phase) |
| Existing API | Fastify 5 + Drizzle + Postgres in `apps/api` (not part of the browser-only MVP) |
| Tests | Vitest 3 (`vitest.config.ts`), fast-check 4, Playwright 1.65 + axe |
| Missing for the new stack | Radix UI, CodeMirror 6, Lucide (now added at the root) |

### Scripts before Phase 0
`test`, `test:watch`, `typecheck`, `dev:web`, `dev:api`, `build:web`, `test:e2e`, `benchmark`,
`analyze:study`, `purge:study`, `docker:up`, `docker:down`.

## Existing code inventory

| Area | Files | Reuse decision |
|---|---|---|
| `packages/core/src/` | 11: schema, hash, reducer, validator, corrupt, grader, hints, tutor-filter, metrics, state, index | Reference only. v1.0 zod contract (camelCase, no `event_id`/`source_ref`, 9 event types) conflicts with v1.2. Do not import from the new `src/vta`. |
| `packages/algos/src/` | 17: bubble, selection, insertion, merge, quick, binary-search, bfs, dfs, stack-queue + builder/inputs/invariants/graph/array/registry/types | **Adopt the algorithm logic and invariants** into the new `arrays` / `graph` / `stack_queue` packs. Events are v1.0-shaped; only the logic carries over. Merge sort currently emits `compare`/`write` but no `call`/`return`/range data. |
| `apps/web/src/` | 44: 24 components, stores, lib, i18n, Tailwind CSS | Old UI. Conflicts with the new flat/hairline/Inter/blue design. Move to `src/legacy/` in Phase 3 after asking; reuse ideas (edge marker/trim math, labels, keyboard handling), not the code. |
| `apps/api/src/`, `e2e/`, `scripts/` | API, old e2e, benchmark/study scripts | Out of the MVP. Leave untouched. |
| Tests | 24 test files, 273 tests | Keep running via the existing Vitest include globs. |

### v1.0 vs v1.2 event-shape mismatch
`packages/core` uses `algorithm`, `oldValue`/`newValue`, `visited`/`queues`, no `event_id`,
no `source_ref`, and no `call`/`return`/`alloc`/`set_next`/`push`/`pop` events. v1.2 requires
snake_case payloads, `event_id`, `source_ref`, recursion events and pack-specific events. The
existing package cannot be used as the new `src/vta`; it is a reference implementation.

## Files touched or moved in Phase 0

| Pre-existing file | Action |
|---|---|
| `CLAUDE.md` | `git mv` → `docs/legacy/CLAUDE.v1.md`; pack CLAUDE.md installed |
| `docs/DESIGN.md` | `git mv` → `docs/legacy/DESIGN.v1.md`; pack DESIGN.md installed |
| `docs/vta-spec.md` | `git mv` → `docs/legacy/vta-spec.v1.0.md`; pack v1.2 installed |
| `.claude/agents/validator-tester.md` | `git mv` → `.claude/legacy/agents/validator-tester.v1.md`; pack version installed |
| `.claude/agents/red-team.md` | `git mv` → `.claude/legacy/agents/red-team.v1.md`; pack version installed |
| `.claude/agents/design-reviewer.md` | `git mv` → `.claude/legacy/agents/design-reviewer.v1.md`; pack version installed |
| `.claude/settings.json` | `git mv` → `.claude/legacy/settings.v1.json`; pack settings installed |
| `.claude/skills/design-check/SKILL.md` | `git mv` → `.claude/legacy/skills/design-check/SKILL.v1.md`; pack skill installed |
| `package.json` | scripts, root deps and dev deps added |
| `vitest.config.ts` | includes `src/**/*.test.ts` and `tests/**/*.test.ts` |
| `.gitignore` | adds `.artifacts/`, `.claude/worktrees/`, `TraceViz-claude-pack.zip` |
| `pnpm-lock.yaml` | updated by `corepack pnpm install` |

New files are listed in `REVIEW.md` at the end; Phase 0 adds the root app scaffold,
`src/vta/types.ts`, `src/packs/types.ts`, `scripts/lint.mjs`, `scripts/shoot.mjs`,
`docs/HANDOFF.md` and this file.

## Legacy files kept in place (not active contract)
- `docs/m4-m7-plan.md`, `docs/team-onboarding-prompts.md`, `docs/claude-setup.md`,
  `docs/README-SETUP.md`, `docs/KICKOFF_PROMPT.md`.
- `.claude/agents/{animation-builder,api-builder,sim-author,vta-guardian,web-ui}.md`.
- `.claude/skills/{add-simulator,trace-debug,vta-compat-check}/`.
- `.claude/hooks/*.py` (old Python hooks; the pack's Node hooks are active now).

## Do not touch without asking
Every tracked file outside `src/**`, `tests/**`, `docs/**`, `.claude/**` that is not listed
above: `apps/**`, `packages/**`, `e2e/**`, `archive/**`, Docker files, `playwright.config.ts`,
`tsconfig.json`, `tsconfig.base.json`, `apps/**/tsconfig.json`, `scripts/*.ts`.
In particular, moving `apps/web` is a Phase 3 decision and needs a fresh approval.

## Hazards
- **Ports:** `apps/web` owns 5173 and Playwright/Docker expect it. The new root app uses **5174**
  until `apps/web` moves; the screenshot script also uses 5174.
- **Tailwind:** exists only in `apps/web`; the new root app has no Tailwind by default. Design
  tokens are plain CSS custom properties (per DESIGN.md), not Tailwind utilities.
- **npm vs pnpm:** `npm run <script>` works because scripts are package-manager agnostic; package
  installs must use `corepack pnpm`.
- **Node_modules:** root dependencies are new; run `corepack pnpm install` after pulling.
- **Hooks:** the pack's PostToolUse/Stop hooks scan changed files under `src/` for gradients,
  shadows, glass, emoji, hardcoded hex, `eval`, renderer/oracle purity. `src/legacy/` is exempt.
- **Research network:** the app must run offline. Paper verification in Phase 1 may use
  WebSearch; interpret “no network” as runtime, not build-time research (noted in HANDOFF.md).

## Phase 5 note — legacy web app remains in place

The planned `git mv apps/web → src/legacy/apps-web` was stopped by the user, so `apps/web`
remains untouched as the legacy M1–M7 practice lab. It is no longer the product UI and is not
what `build:web` builds:
- `build:web` now runs the root Vite app (`vite build`); `dev` also serves the root app on 5174.
- `Dockerfile.web` now builds the root `src/` app and serves its `dist/`.
- `apps/web` and its `@traceviz/web` workspace package are kept for history/reference; its
  Tailwind/paper design is the old palette and is exempt from the new design contract.
- `src/legacy/` exists for future moves but is currently empty of the old app.
- Pre-existing `e2e/` and `playwright.config.ts` still target the legacy app; the new product's
  visual harness is `npm run shoot` (screenshots in `.artifacts/screens/`).

## Cinema v2 / systems packs / Calm Glass (2026-12-08)

New files (all additive; existing tracked files were modified in place, none deleted):
- `docs/PLAN-cinema-v2.md` — this build's plan and acceptance.
- `src/app/glass.css` — the approved Calm Glass layer; the only stylesheet allowed to use blur,
  gradients and soft shadows. `src/app/WhyDialog.tsx` — novelty/gaps panel.
- `src/packs/os_scheduling/`, `src/packs/page_replacement/`, `src/packs/btree/`, `src/packs/concurrency/` — new Topic Packs
  (input, runtime, oracle, programs, index).
- `src/render/templates/Scheduler.tsx`, `Paging.tsx`, `BTree.tsx`, `Transactions.tsx` and the new scene view types;
  `src/render/primitives/Bar.tsx`.
- `renderer/scenes/geometry.py` gained Scheduler/Paging/BTree geometry;
  `renderer/schemas.py` gained the matching Pydantic scene models and template ids.
- `src/narration/explain.ts` — the truthful "why this step matters" line.
- `src/packs/data-edit.ts` — pack-specific "Change a value" adapters.
- `scripts/metrics.ts` + `docs/METRICS.md` + `metrics-results.json` — paper metrics and definitions.
- `docs/manuscript/` — 17-page JETIA manuscript, 17-page IEEE two-column manuscript, 8-page short JETIA version, figures and submission notes; `scripts/make_jetia_long.py`, `make_manuscript.py`, `make_ieee_long.py` and `make_ieee.py` rebuild them.
- `scripts/cinema.mjs` + `npm run cinema:pillow|cinema:manim` — explicit local
  renderer backends. `auto` uses Manim when installed (semantic-step transforms)
  and falls back to Pillow; Manim 0.19.2 is installed locally and end-to-end
  segments, including Scheduler and Transactions, were rendered with it.
- `renderer/tests/test_systems_templates.py` — FramePlan coverage for the three
  systems templates; `renderer/tests/conftest.py` gained their sample scenes.

Changed:
- `src/packs/types.ts` — `BuiltinSpec.eventType` may be `null` for pure query builtins.
- `src/packs/registry.ts` / `index.ts` — new packs are ready; only `trees` remains `soon`.
- `src/render/{templates,lanes}`, `src/cinema/script.ts`, `src/app/{Welcome,Workbench,Inspector,
  CinemaPane,run-session}.tsx/ts`, `src/app/tokens.css`, `src/main.tsx`, `.claude/hooks/slop-scan.mjs`
  (approved glass-layer exemption).
- `tests/packs/pack-contract.test.ts`, `src/packs/packs.test.ts`, `src/library/search.test.ts`
  updated for the new packs and pure-query builtins.

Verification at time of writing: `corepack pnpm test` 981 passed; full typecheck clean;
design/architecture lint clean; `python -m pytest -q renderer/tests` 58 passed; Playwright
screenshots in `.artifacts/screens/` for the new topics with the Cinema service online
(Pillow backend and a small Manim-backed segment) and offline.

## Manuscript finalization (2026-12-10)

- Author block in every manuscript script is filled: Dr. Vijayendra Gaikwad,
  Prasoon Amol Bodke, Atharv Deepak Bodkhe, Pranav Girish Chaudhari, Daksh Nitin
  Chaukhande; Department of Computer Engineering, Vishwakarma Institute of
  Technology (VIT), Pune.
- The two primary deliverables are now:
  `TraceViz_Springer_Manuscript.*` (17 pages, single-column Springer LNEE style,
  built by `scripts/make_springer.py`) and `TraceViz_IEEE_Manuscript.*`
  (8 pages, requested sections, built by `scripts/make_ieee8.py`).
- `TraceViz_IEEE_Extended_Manuscript.*` is the longer 17-page sections-only IEEE
  build written by `scripts/make_ieee_sections.py`.
- `docs/reference/TraceVizIEEEManuscript.pdf` was refreshed from the 8-page IEEE
  build.
- Records still needed before submission: accepted/published dates and a
  corresponding e-mail address if the venue requires one.
