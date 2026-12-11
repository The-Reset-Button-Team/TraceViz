# Architecture

```
TraceScript source + input
  -> lexer/parser/interpreter (src/lang)  -> events
  -> validator + oracles (src/vta)        -> run status, failure
  -> run tree, forks, checkpoints (src/fork)
  -> stateAt / scene-diff / lanes (src/render) -> Workbench (src/app)
  -> cinema script + segment cache (src/cinema) -> Manim/Pillow render service (optional) -> video
learn (src/learn): prediction prompt + attempt log
narration (src/narration): one-line step explanations from the trace
packs (src/packs) + library (src/library): topics as data; search for the welcome page
```

The presentation frame is a separate, token-only glass layer (`src/app/glass.css`). It never
touches trace data; the SVG stage and Cinema remain the only consumers of `State`/`SceneView`.
**Trust boundary.** The interpreter is small and fuzz-tested against plain JS references. Correctness of any run is decided by oracles in `src/vta`, which share no code with the interpreter. Renderer, UI and any future LLM are downstream.

## Runtime
Browser first. Interpreter + validator run in a Web Worker so the UI never stutters; step and event limits guarantee termination. No backend, accounts or network are needed for the SVG Workbench.

**Optional Cinema.** `src/cinema` builds a data-only render script from a validated run (SceneViews + recipes + narration + timings). A self-hosted Python/Manim + ffmpeg service renders **segments** keyed by checkpoint state + events, so a fork reuses the cached prefix and re-renders only the divergent suffix. The video is downstream, never authoritative; the SVG/replay path and the offline app are unchanged when the service is absent. See `docs/CINEMA.md`.

## Layers
| Layer | What | Written |
|---|---|---|
| Primitives | Cell, Node, Edge, Arrow, Pointer, Label, Badge | once |
| Recipes | VTA event type -> animation recipe (data table) | once per event type |
| Templates | ArrayRow, LinkedList, StackQueue, Graph, Scheduler, Paging, BTree layouts (pure, memoized) | once per structure |
| Topic Packs | structure, builtins, reducers, oracle, programs, line notes (`src/packs/<id>/`) | once per subject |
| Programs | TraceScript source for each algorithm | once per algorithm |
Adding an algorithm on an existing pack = a TraceScript program + notes. Adding a subject = a new pack (data + one oracle). No engine changes, no drawing code unless a new layout template is needed.

## Optimizations (MVP)
Stable entity IDs; define-once/instance-many; event->recipe table; transform/opacity only; scene diff; layout cache; checkpoints every 50 events; worker for run + check; run cache keyed by run id. Later: delta storage, windowed timeline above ~1000 events, canvas fallback.

## Systems packs (DBMS / OS)
The v1.2 event catalogue is unchanged. Systems packs reuse semantic events and add pack builtins:

- scheduling: `enqueue`/`dequeue` for the ready queue, `write` for a one-tick advance, `visit` for
  completion, `found` for choosing the shortest job; pure query builtins (`count`, `ready_count`,
  `current_pid`, `remaining`, `quantum_left`) emit no event.
- paging: `read` for an access, `not_found` for a fault, `found` for the victim frame, `write` for
  the load; pure queries (`ref_count`, `page_at`) emit no event.
- B+ tree: `read` for a node visit, `compare` for a key comparison, `probe` for a child descent,
  `write` for the leaf insert; pure queries (`root`, `key_count`, `key_at`, `is_leaf`, `child_for`
  family) emit no event.
- concurrency: `checkpoint` for `begin`/`focus`, `read`/`write` for shared-variable access,
  `enqueue`/`dequeue` for lock/unlock, `visit` for commit. The pack reducer records the schedule;
  the oracle rebuilds the conflict graph and final values independently.

Pack reducers own the state shape and any rebalancing (the B+ tree split/promote). The oracles
re-simulate the policy or validate the structure independently of `src/lang`.

## Security
Learner code is data. Own parser and interpreter. No `eval`, `Function`, dynamic import or host access from interpreted code. Hard limits on steps, events, sizes. Nothing from learner code is rendered as HTML.

## Not in MVP
LLM-drafted programs (stubbed interface only), accounts, mandatory backend, generic trees (BST/heap),
edit-and-continue for code changes. Manim video is an optional Cinema layer, not required for the
core Workbench. DBMS (B+ tree, concurrency) and OS (scheduling, page replacement) packs are now shipped; a new
subject still needs only data + one oracle + (optionally) one template.

## Welcome flow
Welcome page (centered input + grouped topic chips) -> `library.search` -> truthful status line -> Workbench with the trust label. Free-text beyond the library requires an LLM and therefore a server proxy (or a learner-supplied key); that is a later phase behind `draftProgram`. LLM output is data (program text + notes), never authority: sandboxed, oracle-gated, labelled `AI-drafted`.
