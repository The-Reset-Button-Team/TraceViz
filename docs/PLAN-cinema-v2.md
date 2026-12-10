# PLAN — Cinema v2, DBMS/OS packs, and the Calm Glass UI

Status: implementation plan for branch `feat/fork-and-break`.
Goal: make the workbench a *showcase* — a calm, glassy presentation surface around a verified trace,
with rich transitions for complex systems topics, while keeping the VTA contract and renderer purity
unchanged.

## What the user asked for

1. Better animation and transitions; use the existing Manim/Cinema renderer rather than a second
   animation engine.
2. Show complex DBMS and OS topics through the same workbench.
3. Make the novelty and the gaps addressed clear and direct.
4. Improve the UI: liquid glass / glassmorphism / realism / minimalism where it helps.
5. Do not turn this into a deployment project: no new backend, no Docker requirement, no accounts.
6. Keep the architecture clear and honest.

## Non-negotiables

- `src/lang` still produces events; `src/vta` oracles still judge runs. The UI and Cinema never decide
  correctness.
- `src/render` still consumes only `stateAt` and `Run` data; it imports no lang/fork/learn code.
- Every new topic is a **Topic Pack**: data + builtins + reducers + one independent oracle + programs.
- Existing events are reused. No new event types are introduced, so `docs/vta-spec.md` v1.2 stays
  valid. Pack builtins may be pure queries (`eventType: null`) for control/query values.
- The SVG stage remains the authoritative view. Cinema/Manim stays downstream and optional.
- Truthful labels only: `Reference`, `Passes checks (N inputs)`, `Fails: … @ step k`,
  `Error`, `Stopped: step limit`, `Not checked`.

## Visual direction: Calm Glass

The existing flat/hairline design is good for dense data, so it stays for cells, edges and values.
The **chrome** becomes glass:

- ambient light: two very soft radial washes behind the app (light/dark variants);
- glass panels: translucent surface + `backdrop-filter` blur/saturate + 1px inner highlight;
- depth: one soft shadow token, never a glow;
- liquid edges: subtle gradient rim on the hero and active panels (tokens only);
- motion: 180–320 ms, spring-like ease-out; the fork split remains the longest moment;
- data itself stays flat, high-contrast, hairline;
- `prefers-reduced-motion` still removes movement.

This is a deliberate amendment to `docs/DESIGN.md`. The slop-scan hook is narrowed to allow the
approved glass stylesheet only (`src/app/glass.css` + tokens), so the rest of `src/` remains clean.

## New Topic Packs

### 1. OS Scheduling — `src/packs/os_scheduling`

Visual: Gantt chart, ready queue, process table, clock and quantum.

Programs (policy classes):
- `os_fcfs` — First Come First Served
- `os_sjf` — Shortest Job First (non-preemptive, by remaining burst)
- `os_rr` — Round Robin (quantum preemption)

Input: `{ processes: [{ id, arrival, burst }], quantum }`.

State: clock, per-process remaining/state, ready queue, current process, Gantt segments, completed
order, quantum left, last arrival/release markers.

Oracle: an independent reference simulator per policy; compares the Gantt segments, completion order
and final clock. It also checks every segment names an arrived, unfinished process and that the
policy's selection rule holds.

### 2. Page Replacement — `src/packs/page_replacement`

Visual: frame slots, reference string with cursor, hit/fault counters, eviction flash.

Programs (policy classes):
- `page_fifo`
- `page_lru`
- `page_optimal` (Belady)

Input: `{ frames, references }`.

State: frames, load/use times, cursor, hits, faults, last page, evicted page, per-access history.

Oracle: an independent FIFO/LRU/Optimal simulator; compares fault counts, final frames and every
eviction choice.

### 3. B+ Tree — `src/packs/btree`

Visual: multi-key nodes laid out by level, key cells, child edges, highlighted search path, split and
promote markers.

Programs:
- `btree_search` — descend to the correct leaf and report the key.
- `btree_insert` — descend to the leaf and insert; the pack reducer performs the split/rebalance.

Input: `{ keys, target, insert }` (target and insert are optional per program, both generated).

State: root id, node table `{ id, keys, children, leaf }`, visited path, active node/key/child,
found key, last inserted key, last split/promoted key.

Oracle: checks B+ tree invariants (sorted keys, separator keys, equal leaf depth, occupancy), the
leaf key set, the search result and the visited path.

## New render templates

`TemplateKind` grows from four to seven:

- `Scheduler` — Gantt bars + queue + process table
- `Paging` — frame slots + reference strip + stats
- `BTree` — tree of key nodes

Each gets:
- a normalized `SceneView` in `src/render/templates/types.ts`;
- an adapter in `scene.ts` (reads state only);
- a layout in `layout.ts` (memoised where possible);
- a pure SVG template in `src/render/templates/`;
- a `LaneStage` branch;
- Cinema `sceneEntities` mapping;
- Python `TemplateKind`, schema union and `scenes/geometry.py` geometry, so Pillow and Manim draw the
  same scene.

Existing primitives are reused. One new primitive (`Bar`) is added for Gantt/frame segments; it is
defined once in `src/render/primitives`.

## Cinema / Manim

- The existing CinemaScript path is unchanged: TS decides the scene and recipe, Python interpolates
  and encodes.
- New templates are rendered by both backends; Manim stays optional with the Pillow fallback.
- Segment keys already include template + layout + recipes + state, so a fork still reuses the
  pre-divergence prefix for the new topics.
- Add a small local demo path (`npm run cinema:demo` or documented `python -m renderer`) so a showcase
  can be produced without Docker.

## UI work

- `Welcome`: calm hero, glass prompt, topic groups with icons, honest “soon” state, `Why TraceViz`
  action, `Open example`.
- `Workbench`: glass top bar; editor/inspector/stage as floating glass cards; Present mode that hides
  chrome and enlarges the stage; clearer trust badge and narration; timeline remains the hero split.
- `WhyDialog`: five direct claims, each mapped to the gap it addresses, linking to
  `docs/research/novelty-and-gaps.md`. No unsourced numbers.
- New tokens for glass, ambient light, elevation and display type. Data colours stay semantic.

## Novelty / gaps to make visible

- N1 forkable run tree, each branch oracle-judged.
- N4 interpreter + independent oracle split.
- N5 Topic Packs as data (now covering DBMS and OS).
- N6 step-forkable, content-addressed Cinema with honest divergence and prefix reuse.
- New N7: complex systems topics are packs, not bespoke visualisers.
- Gaps addressed: passive watching, no honest evidence label, generated-animation errors,
  one-subject tools.

## Phases and acceptance

1. **Plan + docs** — this file, DESIGN amendment, architecture note.
2. **Calm Glass UI** — welcome, workbench, dialogs, present mode; passes design review; keyboard,
   focus, reduced motion, AA contrast intact.
3. **OS Scheduling + Page Replacement packages** — reference programs pass their oracles; wrong
   programs rejected; deterministic inputs.
4. **Scheduler/Paging templates** — SVG and Cinema scene parity; LaneStage renders both lanes.
5. **B+ Tree pack + template** — search/insert pass oracle; tree invariants property-tested.
6. **Cinema/Python parity** — Python schema and geometry for the three templates; renderer tests.
7. **Docs + evidence** — ARCHITECTURE, CINEMA, DESIGN, REPO_STATE, HANDOFF, novelty-and-gaps.
8. **Gates** — `npm test`, `npm run typecheck`, `npm run lint`; screenshots via `npm run shoot`;
   red-team/design-review notes where possible.

## Explicitly out of scope

- New event types or a VTA version bump.
- LLM-drafted programs.
- Docker/deployment changes.
- Accounts or a mandatory backend.
- Moving the legacy `apps/web`.

## Result (2026-12-08)

- Calm Glass shipped in `src/app/glass.css`; the slop scanner exempts only the
  glass layer and tokens. Welcome, workbench, dialogs, Cinema, and present mode
  use it; data viz remains flat.
- `os_scheduling`, `page_replacement`, `btree` and `concurrency` packs ship with
  reference programs and independent oracles. All pass 200 seeded inputs; the
  break-code sweep flags their mutants.
- `Scheduler`, `Paging`, `BTree` and `Transactions` templates ship in SVG and Cinema
  (Pillow + Manim scene geometry). The stage has Diagram / Cinema / Split views;
  dashboard templates scale to the lane and keep lane titles in HTML; present
  mode hides chrome and gives the active view the full width.
- The Cinema palette now mirrors the app semantic tokens, and the in-app video
  no longer duplicates the burned-in caption with a VTT track.
- Manim 0.19.2 was installed locally and a tiny segment rendered successfully
  through the Manim backend. `auto` uses Manim when installed (semantic-step
  transforms, cached); `npm run cinema:pillow` is the fastest deterministic fallback.
- The novelty/gaps panel is reachable from the welcome page and workbench; it
  now names forkable concurrency as the unique claim.
- "Change a value" now works on every pack through a pack-specific adapter. SJF
  and page replacement also expose decision forks; the other systems topics use
  code/schedule edits. A priority-scheduling program was added.
- `npm run metrics` writes `metrics-results.json`; `docs/METRICS.md` defines the
  accuracy, performance, learning and novelty parameters for the paper.
- `docs/manuscript/` contains the 17-page JETIA manuscript, a 17-page IEEE two-column manuscript and an 8-page short JETIA version; all follow the reference template style
  in `docs/reference/Template JETIA.docx`; the PDF is a Word-rendered preview.
- The landing page is now an editorial topic index, not a hero/chip layout.
- Every step shows what happened, why it matters, and what comes next. The
  transport has independent Speed (clock) and Motion (transition) controls.
- A golden-angle categorical palette (`--data-1..5`) identifies processes,
  transactions and topics; Manim plays semantic `Transform`/`FadeIn`/`Circumscribe`
  animations rather than one still per 30fps frame.
- Gates: 981 unit/property/fuzz/mutation tests passed; full typecheck clean;
  design/architecture lint clean; Python renderer tests 58 passed.

Known limitation: the systems packs expose code forks and (where a comparison
exists) decision forks; the data-fork popover stays array-specific because the
fork engine's data edit is defined over a numeric array.
