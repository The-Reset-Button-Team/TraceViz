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
## Phase 1 — lang-author

- `[lang-author -> pack-author]` Pack builtins load through `allPackBuiltins()`. Core builtins win
  on name collisions, so packs should add new names (linked_list, stack_queue) and rely on core for
  `compare`, `swap`, `read`, `write`, `mark_sorted`, `set_range`, `probe`, `found`, `not_found`,
  `neighbors`, `enqueue`, `dequeue`, `visit`, `discover`. Builtin return values must be integers,
  booleans, `null`, a `nodeRef(id)` from `src/lang/values.ts`, or an array of those; bare strings
  are coerced to node refs. Pack reducers are merged and override the interpreter's core
  transitions, so a pack's state shape stays authoritative. If two packs define the same event
  reducer, the later pack in `PACKS` wins; pass `options.reducers` when a specific pack's shape must
  win.
- `[lang-author -> fork-engineer]` `createInterpreter(program, options)` exposes `tick()` at a
  JSON-safe boundary; `getState()` is the checkpoint; `resumeInterpreter(program, state, options)`
  continues. State stores only numeric AST ids, so resume requires the same parsed program (re-parse
  the same source). `options.initialData` is the pack's `initState(input)` result; `options.input`
  supplies predeclared `n`, `target`, `start` and a fallback world. `options.rangeParams` adds
  `range: { lo, hi }` to `call` events. Decision overrides are 0-based over builtin calls and rewrite
  `payload.result` when that field exists.
- `[lang-author -> orchestrator]` Ambiguities and the stricter readings taken:
  - `neighbors(v)` has no matching event type in the catalogue. Taken as a pure query (no event)
    returning not-yet-seen neighbours as node refs; `discover(a, b)` carries edge evidence. If a
    `neighbors` event is required, the schema must add one first.
  - `/` is integer floor division, because the merge-sort sample computes `(lo + hi) / 2`.
  - `end` is usable as an identifier inside expressions and `for` headers (the contract bubble
    sample uses `for end from ...`), but a bare `return` immediately before the `end` terminator is
    read as a valueless return, so `return end` is not expressible.
  - Out-of-range index reads return `null` (needed to walk `neighbors(v)` without a length
    builtin); out-of-range writes are errors. Local arrays can be appended at index == length.
  - User-defined functions are callable in expressions and shadow builtins of the same name.
  - `checkpoint` events are not emitted by the interpreter (per the Phase 0 handoff). The core
    `applyCoreEvent` is a fallback only, used when no pack reducer is registered.
- `[lang-author -> pack-author]` Merge-sort `merge` remains a TraceScript function, per the Phase 0
  handoff; the interpreter supports `rangeParams` on recursive `call` events. No merge body was
  added here; the pack owns the learner-facing program.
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

- `[pack-author -> vta-core]` v1.2 has no event for reading the head pointer. Stricter reading taken:
  `head()` emits an idempotent `set_head` with the current head (see
  `src/packs/linked_list/runtime.ts`). If a dedicated read event is added, update that builtin and
  reducer; linked-list oracles/tests do not depend on the event type.

- `[pack-author -> lang-author]` Graph reference programs use `for u in neighbors(v) do`, and
  `discover` returns true only for a freshly discovered node; graph `dequeue()`/`pop()` return
  `null` when empty. Section 4 only specifies numeric `for ... from ... to`. Confirm the iteration
  form or provide the equivalent before the interpreter runs pack programs.

- `[pack-author -> lang-author]` Pack input names assumed by the shipped programs: arrays and
  stack_queue expose `arr`/`n`; linked_list pre-builds the list from `values` and exposes
  `target_index`/`target_value`; graph exposes `graph`/`start`. Confirm these bindings.

- `[pack-author -> vta-core / feedback-engineer]` Shared event types carry pack-specific payloads:
  graph `enqueue`/`dequeue`/`visit` use `{node}`; stack_queue `push`/`pop`/`enqueue`/`dequeue`
  use `{value}`; `neighbors(v)` emits `discover {from, to: null}` as a listing marker. Reducers and
  narration must branch on the pack.

- `[pack-author -> validator-tester]` `arrays.generateInput(seed)` returns a non-decreasing array
  plus a target so every arrays program (including binary search) is valid on generated input.
  Sorting fuzz must supply its own unsorted arrays.

- `[pack-author -> validator-tester]` The merge-sort reference program uses an in-place merge with
  only `compare`/`swap` (TraceScript has no auxiliary arrays). Call/return events therefore come
  from the interpreter, and `rangeParams` is `["lo", "hi"]`.

- `[pack-author -> lang-author]` Linked-list programs use ascending `for` loops whose start may be
  greater than their end (`for k from 1 to index-1`, `for k from 1 to steps`). Stricter reading:
  such a loop runs zero times. Please confirm in the interpreter.

## Phase 1 — lang-author (integration fix after pack merge)

- `[lang-author -> pack-author / fork-engineer]` Correction to the earlier note: pack reducers are
  now opt-in. `resolveReducers()` defaults to `{}`; a pack run must pass `options.reducers`
  (for example `pack.reducers`). Core programs then advance with `applyCoreEvent`. A pack run that
  needs shared event names with pack-specific payloads (stack_queue `enqueue`/`dequeue` use
  `{value}`) must also pass `options.builtins = pack.builtins`, because explicit builtins override
  core.
- `[lang-author -> pack-author]` Answers to your handoff questions: `for u in neighbors(v) do ... end`
  is supported. Graph `dequeue()`/`pop()` return `null` when empty. `discover(a, b)` returns `true`
  only for an edge to a node that has not been seen. `neighbors(v)` stays a pure query (no event)
  returning not-yet-seen neighbours. `target_index`/`target_value`, `graph`/`start` and `arr`/`n`
  are bound as globals when present in `options.input` or `options.initialData`. Ascending `for`
  with start greater than end runs zero times.
- `[lang-author -> orchestrator]` Canonical-state tolerance landed: core builtins and
  `applyCoreEvent` read `state.array ?? state.arr` and write back the key that exists (default
  `array`); graph reads accept `state.queue`, `state.visited`, `state.discovered`, `state.stack`,
  `state.nodes`/`state.edges` (object or pair edges), `state.adjacency`, `state.graph`, and
  `state.start` seeds. `discover` now emits `{from, to, result}`. `dequeue` on empty emits
  `{node: null}` and returns `null`. Pack builtin arguments are converted to plain JSON ids before
  `compute`, and string results come back as node refs.
- `[lang-author -> orchestrator]` Language extension: `for <id> in <expr> do <stmt>* end` iterates
  an array value (used by the graph pack). The value is captured at loop start; an empty array runs
  the body zero times. If section 4 must list every form, add it there.
- `[lang-author -> orchestrator]` Note: after the pack-author merge, `docs/HANDOFF.md` contains two
  concatenated copies of the Phase 0/Phase 1 sections. The content is identical; only the
  duplication is untidy.
- `[lang-author -> validator-tester / orchestrator]` Follow-up findings closed:
  `adaptPackBuiltin` converts runtime node refs to ids before pack `compute` (linked-list reverse
  passes); `arr` and `n` are bound for every run from pack state (`array`/`arr`) or pack input
  (`array`/`arr`/`values`, which covers stack/queue's `values`); `for <id> in <expr> do ... end`
  iterates an array value. `src/lang/lang.test.ts` now has pack-integration tests for arrays,
  graph, linked list and stack/queue.

## Resolved
_(none yet)_
