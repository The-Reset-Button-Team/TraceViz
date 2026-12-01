# Handoffs

Format: `[from -> to] request` with the question, the stricter reading taken now, and what
would change if the reading is wrong. The orchestrator resolves these between phases.

## Open (Phase 0)

- `[orchestrator -> vta-core]` The spec's `Algo` union lists only `bubble_sort`, `binary_search`
  and `bfs`, but Topic Packs ship merge sort, linked list, stack/queue and graph programs.
  Stricter reading taken: `Algo = CoreAlgo | (string & {})` so pack program ids type-check.
  If the union must stay closed, add the pack ids explicitly in `src/vta/types.ts`.

- `[orchestrator -> vta-core]` `RunTree` is referenced but not defined. Conservative shape:
  `{ runs: Record<string, Run>; rootId: string }`, with `Run.parent` carrying the fork link.
  fork-engineer should confirm before relying on any other shape.

- `[orchestrator -> lang-author / pack-author]` Spec limit says arrays `<= 32`, but DESIGN asks
  for 48-element runs at 60 fps. Stricter reading taken for now: the interpreter enforces
  `<= 32`; the renderer must still hit 60 fps on 32. If 48 is required, raise the limit and
  record the change in the spec.

- `[orchestrator -> lang-author / pack-author]` The merge-sort sample calls `merge(lo, mid, hi)`
  but supplies no TraceScript body. Treat `merge` as a TraceScript function defined in the
  reference program (preferred) or a pack builtin; do not special-case it in the interpreter.

- `[orchestrator -> vta-core]` `checkpoint` is in the event catalogue but no emitter is
  specified. Conservative reading: checkpoints are a storage detail of `src/fork`/`src/vta`,
  not events emitted by the interpreter. If they must be events, the validator must accept them
  as metadata.

- `[orchestrator -> research-librarian]` "No network in this build" is read as app-runtime
  offline. Paper verification may use WebSearch/WebFetch; the app must never make network calls.

- `[orchestrator -> stage-ui]` The root Vite app runs on port 5174 so it does not collide with
  the legacy `apps/web` on 5173. Keep 5174 until the legacy app is moved in Phase 3.

## Resolved
_(none yet)_

## Phase 1 — vta-core

- `[vta-core -> lang-author / pack-author]` Replay state field names. Core reducers use:
  `array`, `target`, `low`, `high`, `found` (number or null), `sorted` (number[] indices),
  `queue` (string|number[]), `stack` (number[]), `visited` (string|number[]),
  `nodes` (Record<string, { value: number; next: string | null }>), `head` (string|null),
  `call_stack` (Array<{ fn, depth, args, range? }>). A pack that uses different names must
  register its own reducer. Stricter reading taken: `initState` uses these names until a pack
  overrides them.
- `[vta-core -> lang-author / pack-author]` The catalogue omits `push`/`pop` payloads. Stricter
  reading: `push`/`pop` use `{ value: number }`. `enqueue`/`dequeue`/`visit` use `{ node }`
  (non-empty string id or integer value) per the catalogue, so stack/queue `enqueue`/`dequeue`
  also use `node`. Tell vta-core if a pack needs another key.
- `[vta-core -> lang-author]` `call.range` is accepted as opaque JSON because the contract does
  not define its shape. The reference harness uses `[from, to]`; consumers must agree before
  relying on a shape.
- `[vta-core -> validator-tester / fork-engineer]` Validation API is
  `validateRun(value, { oracle?, invariants?, reducers?, limits? })`. `invariants` are
  `({ run, frames }) => OracleResult`; `oracle` is the pack's `(input, run) => OracleResult`.
  Postconditions are skipped when no oracle is supplied and for non-completed runs. Schema
  rejects unknown run fields, unknown event payload keys and unknown event types.
- `[vta-core -> fork-engineer]` `stateAt(run, seq)` is the state after `seq` events: 0 is the
  initial state and `events.length` is the final replayed state. Out-of-range integers are
  clamped; non-integers throw `VtaError`. Checkpoints are stored every 50 events and cached per
  Run; the cache is invalidated when the reducer registry changes.
- `[vta-core -> fork-engineer]` `firstDivergence` compares event type + payload first
  (`seq` = event index). For state divergence `seq` is a `stateAt` index (0 initial, i+1 after
  event i). A length difference reports kind `event` at the first missing event.
- `[vta-core -> primitives-builder]` `mark_sorted` records `sorted: number[]` (unique indices);
  `not_found` sets `found: null`; `probe` does not change state; `call`/`return` maintain
  `call_stack`.
- `[orchestrator -> all]` Phase 1 worktree branches were seeded from `main` (da5853b), not from
  `feat/fork-and-break` (0a60da0). vta-core fast-forwarded its branch to 0a60da0 before starting;
  other lanes may need the same.
