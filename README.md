# TraceViz

**An interactive algorithm-practice lab that uses deterministic, replay-verified execution traces as the source of truth and LLMs only to paraphrase already-proven facts.**

> **Current build (branch `feat/fork-and-break`).** The live product is the root Vite/React app in
> `src/` (port 5174): a forkable, oracle-checked trace workbench with eight Topic Packs — arrays,
> linked lists, stack/queue, graphs, OS scheduling, page replacement, B+ tree and concurrency —
> plus an optional
> Cinema presenter (Manim when installed, Pillow fallback). The UI is the Calm Glass
> workbench; the SVG stage is authoritative. The older M1–M7 monorepo in `packages/*` and `apps/*`
> remains as the legacy practice lab. Start with [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
> [`docs/DESIGN.md`](docs/DESIGN.md), [`docs/CINEMA.md`](docs/CINEMA.md), [`docs/METRICS.md`](docs/METRICS.md), [`docs/manuscript/README.md`](docs/manuscript/README.md), and
> [`docs/research/novelty-and-gaps.md`](docs/research/novelty-and-gaps.md). The Python/Manim
> sections below describe the original prototype, archived under `archive/python-vta/`.

### Current architecture (root app)

```
TraceScript + input
  -> src/lang       events (deterministic interpreter)
  -> src/vta        validate + replay + independent oracle
  -> src/fork       run tree, checkpoints, data/decision/code forks
  -> src/render     stateAt -> SceneView -> SVG primitives + recipes
  -> src/cinema     CinemaScript -> cached segments -> Pillow / Manim -> video
  -> src/app        Workbench + Calm Glass chrome + present mode
```

Adding an algorithm on an existing structure is a program + notes. Adding a subject is a Topic Pack
(`src/packs/<id>/`: structure, builtins, reducers, one independent oracle, programs) plus, when the
structure is new, one scene template. The renderer never computes algorithm state; oracles never
import `src/lang`; the video never decides correctness. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

### What is different

- **Forkable evidence.** Change a value, a decision, or the code; each branch keeps a real prefix and
  is judged separately.
- **Independent oracles.** The interpreter produces events; the pack oracle judges the result. A
  failing trace is never repaired by the UI.
- **Concurrency as a schedule.** Two transactions interleave on one trace; the conflict graph and
  final values are rebuilt by an oracle. Fork the interleaving and watch serializability change.
- **Complexity as packs.** OS scheduling, page replacement, B+ tree and concurrency use the same
  fork tree, trust labels, SVG stage and Cinema path as arrays and graphs.
- **Cinema downstream.** A semantic step becomes a Manim `Transform`/`FadeIn` with a focus cue; the
  video is a presenter, the SVG trace is authoritative, and the prefix cache is content-addressed.

Claims and closest prior work live in [`docs/research/novelty-and-gaps.md`](docs/research/novelty-and-gaps.md).

---

## The Problem

Students struggle with process-based CS concepts — B-tree insertion, page replacement, CPU scheduling — because these involve **multiple states and transitions**, not a single fact to memorize.

A textbook says:

> "Insert the key into the B-tree, and if the node overflows, split it."

But it doesn't show *what the tree looked like before*, *where the key went*, *why the node became full*, *when the split happened*, or *which key moved upward*.

Existing AI animation tools can generate visually attractive animations — but an LLM can get the actual sequence wrong. An animation may look perfectly polished while showing an **incorrect** B-tree split.

---

## The Core Idea — Trace First

TraceViz does **not** work like this:

```
User → LLM → Manim → Animation
```

It works like this:

```
User → Deterministic Simulator → Execution Trace → LLM → Manim → Animation
```

The deterministic simulator is the source of truth.

**Python determines WHAT happens. The LLM determines HOW it is presented.**

This separation is the central design principle of the entire project.

---

## Architecture

```
                 USER REQUEST
                      |
                      v
             PRIMITIVE CACHE CHECK
                /          \
          HIT /              \ MISS
            /                  \
           v                    v
     Cached Output      Deterministic Python
                             Simulator
                                |
                                v
                        VERIFIED TRACE (JSON)
                                |
                  +-------------+-------------+
                  |                           |
                  v                           v
         Interactive Preview          LLM Trace-to-Manim
                  |                           |
                  |                           v
                  |                    Manim Renderer
                  |                           |
                  +-------------+-------------+
                                |
                                v
                        Student Interface
```

The trace is the central data structure — animation, UI, and explanation all derive from it.

Note the left branch: the interactive preview reads the trace **directly**, without waiting on the LLM or a Manim render. That shortcut is what makes step-through interaction responsive.

---

## What is an Execution Trace?

A structured record of how the concept changes over time — enough information to reconstruct the visual state at every important step.

```json
{
  "concept": "LRU Page Replacement",
  "input": [1, 2, 3, 1, 4],
  "steps": [
    { "step": 1, "reference": 1, "state": [1],       "action": "page_loaded" },
    { "step": 2, "reference": 2, "state": [1, 2],    "action": "page_loaded" },
    { "step": 3, "reference": 3, "state": [1, 2, 3], "action": "page_loaded" }
  ]
}
```

---

## Initial Concepts

| Domain | Concept | Demonstrates |
|---|---|---|
| DBMS | B-Tree insertion and node splitting | hierarchical structure, overflow, splitting, key promotion |
| OS | LRU page replacement | sequential execution, frame state, eviction decisions |

Two concepts are enough to prove the architecture. More follow once the core pipeline works.

---

## Features

- **Replay-verified rendering** — every frame comes from `replayStates`; a trace that fails schema,
  replay, final-state, or invariant checks renders nothing and shows the error
- **Four practice modes** — Watch, Predict, Simulate (Be the Computer), and Bug-Hunt
- **Live drill-down** — pause at any step and ask why / why not; answers are template predicates
- **Adjustable pace** — play, pause, previous, next, speed control, timeline scrub, keyboard shortcuts
- **Dark mode** — class-based theme with a persisted preference and system fallback, WCAG contrast
- **Guardrailed AI hints** — the LLM may only rephrase a trace predicate; filtered replies fall back
  to the template
- **Classes and reports** — join codes, misconception aggregation, CSV export for teachers
- **Study mode (flagged)** — consent, 3-arm block randomization, pre/post/delayed tests, pseudonymous
  export, GDPR delete
- **Exact grading** — `eventSignature` compares event type and payload, never an LLM judgment
- **Worker validation** — large traces are validated off the main thread to keep playback responsive

---

## Tech Stack

| Layer | Technology |
|---|---|
| Core contract | Pure TypeScript + zod (`packages/core`: schema, reducer, validator, grader, hints) |
| Algorithms | TypeScript generators + invariants (`packages/algos`) |
| Frontend | React 19 + Vite + Tailwind CSS 4 + Zustand (`apps/web`) |
| API | Fastify 5 + Drizzle + Postgres 16 (`apps/api`) |
| AI | Provider behind a validated rephrase-only interface (`apps/api/src/llm`) |
| Tests | Vitest + fast-check (property/corruption), Playwright + axe (E2E/a11y) |
| Deploy | Multi-stage Dockerfiles + `docker-compose.yml` |

---

## Project Structure

```
TraceViz/
├── packages/core/       # schema.ts contract, hash, reducer, validator, grader, hints, metrics
├── packages/algos/      # one module per algorithm + registry
├── apps/web/            # React/Vite UI: Watch, Predict, Simulate, Bug-Hunt, classes, study
├── apps/api/            # Fastify API: auth, classes, attempts, reports, tutor, study
├── e2e/                 # Playwright + axe specs
├── scripts/             # benchmark + study-export analysis
├── archive/python-vta/  # archived Python/VTA prototype (history, not the contract)
└── docs/                # spec, M4–M7 plan, design and onboarding docs
```

Adding an algorithm is one module plus one registry entry; no algorithm logic lives in the UI.

---

## Getting Started

Requires Node 22 and Corepack (`pnpm` is used through Corepack).

```bash
corepack pnpm install
corepack pnpm test          # core, algorithms, API, web unit tests
corepack pnpm typecheck     # strict TypeScript, no `any`
corepack pnpm dev:web       # Vite dev server on :5173
corepack pnpm dev:api       # Fastify API on :3001 (needs DATABASE_URL)
corepack pnpm build:web
corepack pnpm benchmark
```

### Docker (web + API + Postgres)

```bash
docker compose up --build
# web: http://localhost:8080  (nginx proxies /api to the API)
```

Migrations run automatically before the API starts. The compose file enables `STUDY_MODE`,
`ALLOW_TEACHER_SIGNUP`, and template-only tutor hints for local exploration.

### Cinema (optional Manim video)

The SVG Workbench is the default and works offline. To add the side-by-side Manim video rail:

```bash
python -m pip install -r renderer/requirements.txt
corepack pnpm cinema:render        # FastAPI render service on :8000
corepack pnpm dev                  # Workbench on :5174
```

Cinema is enabled by default and probes `VITE_RENDER_URL` (default
`http://localhost:8000`); if the service is down it falls back to SVG. For the
full Manim backend instead of the deterministic Pillow test renderer, build
`Dockerfile.render` with `INSTALL_MANIM=1` (or install `requirements-manim.txt`).
GPU: `CINEMA_GPU=1` uses headless OpenGL; `CINEMA_ENCODER=nvenc` uses NVENC when
available, with a libx264 fallback.

`corepack pnpm cinema:test` runs the Python service tests; `corepack pnpm test --
src/cinema` runs the TS contract tests; `corepack pnpm cinema:docker` starts the
`cinema` compose profile.

### Keyboard shortcuts

`Space` play/pause · `←`/`→` step · `Home`/`End` jump · `1`–`4` switch mode.

---

## Claude Code setup

This repository ships a Claude Code configuration: specialist subagents, on-demand skills,
git worktrees for parallel work, and hooks that run tests and guard the visual contract.

- [`CLAUDE.md`](CLAUDE.md) — always-on rules and layer boundaries
- [`docs/claude-setup.md`](docs/claude-setup.md) — agent roster, phases, worktrees, hooks, research notes
- [`docs/DESIGN.md`](docs/DESIGN.md) — visual pass/fail contract

Commit the setup before spawning worktree agents: worktrees branch from the default branch.

---

## Team

Four members, four connected layers of one pipeline — not four separate projects.

```
M1: Concept Input → Simulator → Raw Trace (JSON)
        |                              \  (direct, for instant preview)
M2: Verify + Enrich → Verified Trace     \
        |                                 \
M3: Trace → Primitives → LLM → Manim → Rendered Output (cached)
        |                                 /
M4: Trace Viewer + Playback  ←———————————
```

| Member | Role | Owns |
|---|---|---|
| M1 | Trace Engine Lead | Deterministic simulators, JSON trace schema, what-if replay |
| M2 | Trace Intelligence Lead | Trace verification, student code → trace, "why" explanations, prediction checking |
| M3 | Animation Lead | Animation primitives, LLM trace-to-Manim pipeline, primitive coverage validation, render cache |
| M4 | Interactive Frontend Lead | Trace viewer, playback controls, drill-down, predict-next-step UI, comparison view |

**Shared interfaces** (frozen early, owned by one member each):
- Trace JSON schema — M1 owns, everyone consumes; nobody invents their own format
- Verified trace schema — M2's output, a superset of M1's raw trace
- Primitive manifest — M3 owns; M2's event names must map to it 1:1
- Render output format — M3 → M4

---

## Development Priority

1. Core simulators (B-tree, LRU)
2. Trace format
3. Trace viewer
4. Animation primitives
5. Trace → Manim
6. Cache
7. Personalization
8. Drill-down
9. Evaluation

Don't jump ahead. The basic trace pipeline has to work first.

---

## Branching

```
m1/trace-engine
m2/trace-intelligence
m3/animation
m4/frontend
```

Work on your branch, open a PR into `main`, get one approval.

---

## Design Constraints

The project deliberately avoids:

- Making the LLM the source of truth for algorithm state
- Claiming deterministic correctness without actual deterministic execution
- Claiming real-time generation where interaction requires full regeneration
- Expanding to every CS subject before the core pipeline works
- Fabricating results or capabilities that aren't implemented

If something is technically difficult, the answer is a simpler version that still demonstrates the core idea.

---

## Evaluation (Proposed)

**System performance:** trace generation latency, animation generation latency, render time, cache-hit rate, interaction response time, primitive reuse rate.

**Student learning:** pre-test/post-test, comprehension questions, ability to predict the next state, ability to explain why a transition occurred.

These are proposed methods. No results have been collected yet.

---

## What Makes TraceViz Different

Not "an AI that creates educational videos." The combination is:

**Execute → Trace → Visualize → Interact → Learn → Evaluate**

Trace-first · deterministically correct · LLM-assisted (not LLM-authored) · interactive · personalized · responsive.

---

## License

MIT
