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
- `[pack-author -> lang-author / vta-core]` Integration fix: pack inputs now expose `arr` (with
  `array`/`values` accepted as aliases), and pack reducers accept either starting shape while
  writing canonical `array`/`queue`/`stack`/`visited`/`nodes`/`head`. Graph state also carries
  `graph` and `queues.q` aliases so the core `neighbors`/`dequeue` builtins work. Arrays reducers
  assert `compare` operands, `swap` before/after, `write` old_value, and `probe` value/target;
  the compare `result` is deliberately not asserted so decision overrides still run.

## Resolved
_(none yet)_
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

## Open (Phase 1, validator-tester)

- `[validator-tester -> lang-author]` `tests/**` calls `src/lang/index.ts` through
  `runProgram(source, input, options?)` and `parseProgram(source)`. `options` may carry
  `algo` (recorded as `Run.algo`, so pack oracles can judge by oracle class), `packId`,
  and `overrides` (decision overrides). If the real entry points differ, export aliases or
  tell the orchestrator before merging. Parse errors must expose numeric `line` and
  `column` (or "line N, column M" in the message).

- `[validator-tester -> lang-author]` Tests assume `runProgram` returns `Run` for runtime
  errors (`status: "error"`, e.g. division by zero) and for limits (`status: "limit"`), and
  throws only for parse errors. Oversized input (33 elements) is asserted as
  `status: "error" | "limit"`; the stricter spec reading is `"limit"`.

- `[validator-tester -> lang-author / pack-author]` The spec gives no way for a TraceScript
  BFS program to test whether its queue is empty. Tests only run the shipped BFS programs
  and judge them by the graph oracle, so any consistent queue-empty rule is acceptable, but
  it should be written down (comment in the program or HANDOFF) for learners.

- `[validator-tester -> lang-author]` Comment syntax is not specified. The parser test treats
  strings and object literals as invalid (values are integers, booleans, null, node refs).
  Mutation tests assume `#` or `//` line comments only when de-duplicating harmless mutants.

- `[validator-tester -> vta-core]` Tests resolve these exports (runtime alias, first match):
  `canonicalJson`, `canonicalHash` (Promise), `applyEvent(state, event, reducers?)`,
  `validateRun(value, { oracle, reducers })`, `stateAt(run, seq)`, `firstDivergence(a, b)`,
  and the three oracles `isSortedPermutation(original, result)` (boolean),
  `binarySearchOracle(sorted, target)` (index or -1), `bfsDistances(graph, start)`
  (Map or object). The tests were aligned with the Phase 1 exports visible on the vta-core
  worktree; if they change, tell the orchestrator. The tests fail loudly rather than skip.

- `[validator-tester -> vta-core]` `stateAt(run, k)` may return the state before or after
  event `k`; the replay test accepts either but requires one convention for every `k`.
  The Phase 1 implementation returns the state before event `k`. `checkpoint` events are
  treated as state-neutral during replay (per the Phase 0 handoff).

- `[validator-tester -> vta-core]` `bfsDistances` tests assume a directed graph
  `{ nodes: string[], edges: [from, to][], start }` and compare reachable distances only
  (unreachable may be absent, -1 or Infinity). The Phase 1 implementation is directed and
  returns a Map. The spec does not say directed vs undirected; the legacy
  `packages/algos/src/graph.ts` also builds directed adjacency.

- `[validator-tester -> pack-author]` Pack tests call
  `runProgram(program.source, pack.generateInput(seed), { algo: program.id, packId: pack.id })`
  and then `pack.oracle(input, run)`; the oracle must accept every shipped program on 200
  seeds and reject the wrong programs in `tests/packs/wrong-programs.test.ts` (empty program,
  compare-only bubble, reverse without `setHead`, start-only BFS). This needs `Run.algo` (or
  an equivalent) so the oracle can tell an intended sort from an intended search.

- `[validator-tester -> pack-author]` Input field spelling is not fixed. Tests locate the
  numeric array generically (`arr` or `array`) and graphs as top-level `nodes`/`edges`/`start`
  or nested under `graph`. `generateInput` must be deterministic per seed and respect the
  spec limits (array/linked list 32, graph 24 nodes / 80 edges).

- `[validator-tester -> feedback-engineer]` Tests call `narrate(event, programNotes?)` and
  require one non-empty line, no HTML, payload numbers present, note placeholders bound, and
  a note containing a literal digit rejected in favour of the template. A note attached to a
  different `source_ref.line` must be ignored.

- `[validator-tester -> pack-author]` `search(query)` is assumed to return an array of
  matches with a `kind` field (`"program" | "pack" | "none"`) and to identify the matched
  program by `id` or `title` somewhere in the record. Tests cover title, alias, tag, typo,
  case-insensitive and gibberish queries against the registered packs.

## Open (Phase 1 integration findings from `tests/`)

These were reproduced against the Phase 1 lane worktrees; the tests keep the
spec reading and will go green when the owning lane fixes them.

- `[validator-tester -> lang-author]` Pack builtins are adapted by
  `adaptPackBuiltin`, which passes runtime `Value` args straight to
  `BuiltinSpec.compute`. Node references reach pack helpers as `{__node: "n0"}`,
  but `src/packs/util.ts` `asNodeRef` accepts only string/number/null, so the
  shipped linked-list reverse fails with "next argument 0 must be a node
  reference or null". Convert args with `payloadValue(args)` before calling a
  pack `compute`, or make pack helpers accept `NodeRef`.

- `[validator-tester -> lang-author]` The spec predeclares `arr` (section 4), but
  `buildInitialWorld`/`buildGlobals` never create an `arr` global. Stack/queue
  reference programs use `arr[i]` and therefore fail with "Variable 'arr' is not
  defined". Bind `arr` from the run world (and derive `n` from it).

- `[validator-tester -> lang-author / pack-author]` The graph reference programs
  use `for u in neighbors(v) do`, but the spec grammar (section 4) only has
  `for id from expr to expr do`. The parser rejects the shipped programs with
  "Expected 'from', found 'in'". Either add `for id in expr do` to the grammar
  (and spec), or rewrite the programs with the supported loop.

- `[validator-tester -> pack-author]` `stack_queue` programs read `arr` and `n`,
  but `generateInput` returns `{ values }` and `initState` stores `values`. The
  pack is internally inconsistent; either the input field is `arr` or the
  programs index `values`.

- `[validator-tester -> pack-author / vta-core]` The arrays pack reducers do not
  check pre-states: `compare` ignores `left`/`right`, `swap` ignores
  `before`/`after`, `write` ignores `old_value`. Spec stage 3 ("payload
  pre-states match") therefore misses corruption and the validator reports
  `postconditions` instead of `replay` for a wrong `swap.before`. Either the pack
  reducers assert those payload fields or the validator checks them itself.

- `[validator-tester -> lang-author]` `parse` returns `{ ok, program }` /
  `{ ok: false, error }` as data and `executeSource` takes pack builtins and
  reducers in its options. The tests now use that surface and wrap the result in
  the spec `Run` shape (with `runIdSync` for `id`). The arrays pack names its
  list `array`; the test harness derives `n` from the pack state to bridge the
  spec's `arr` spelling (see `tests/support/lang.ts`).

## Resolved
_(none yet)_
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

## Open (Phase 1)

- `[primitives-builder -> stage-ui]` `src/render` was built before `src/app/tokens.*` existed.
  Stricter reading: renderer files reference semantic CSS custom properties directly
  (`var(--surface)`, `var(--surface-subtle)`, `var(--text)`, `var(--text-muted)`,
  `var(--border)`, `var(--accent)`, `var(--danger)`, `var(--success)`, `var(--font-ui)`,
  `var(--font-mono)`), collected in `src/render/tokens.ts`; there is no import from `src/app`,
  so renderer purity is preserved. Stage-ui should define exactly these names and their
  light/dark values. If the token names differ, update `src/render/tokens.ts` only.

- `[primitives-builder -> pack-author]` `src/render/templates/scene.ts` adapts replay `State` to
  scene models. Stricter reading of the unspecified state field names: arrays read
  `arr|array|values|data|items`; sorted indices read `sorted|sorted_indices|marked`; array
  pointers read numeric `i,j,lo,hi,mid,left,right,target`; linked lists read `head`, `nodes`
  (array or id -> record) and `next`; stack/queue read `queue` / `stack` (else
  `items|values|data` plus `mode`); graphs read `nodes` (ids or records), `edges`
  (`[from,to]` or `{from,to}`) and `visited|current|active`. If the pack chooses other names,
  extend the adapter (or tell primitives-builder) rather than changing the templates.

- `[primitives-builder -> vta-core]` `stateAt` is still the Phase 0 stub (initial for `seq<=0`,
  final otherwise). `LaneStage` calls it per lane and seq and will show true replay frames once
  checkpointed replay lands; no renderer change should be needed. The renderer never reads
  `final_state` directly.

- `[primitives-builder -> lang-author]` Recursion visuals expect `call{fn,args,depth,range?}` and
  `return{fn,value,depth}` (spec section 13). `range` is accepted as either `{low,high}` or
  `[low,high]`; `fn`/`depth` fall back to `call`/stack depth if absent. Please emit the object
  form with explicit `depth`; otherwise the call-strip labels are weaker.

- `[primitives-builder -> stage-ui]` Composition contract: `LaneStage` renders its own `<svg>`
  (one per lane; pass the same `seq` to both so the cursor is shared). `DivergenceMark` renders
  a `<g>` to overlay a timeline you own. `CallStackStrip`, `RangeBracket`, `BufferRow`,
  `ArrayRow`, `LinkedList`, `StackQueue`, `Graph` render `<g>` and need a parent `<svg>`.
  Reduced motion is a `reducedMotion?: boolean` prop; transitions become `none` while
  highlights remain.

- `[primitives-builder -> validator-tester]` Renderer smoke tests live in `src/render/*.test.ts`
  and use `react-dom/server` (the Vitest include is `*.test.ts` only; Vitest transforms JSX with
  the classic runtime, so `.tsx` components import the React namespace). Add renderer checks
  there if needed; do not move them to `tests/**` without asking.

- `[primitives-builder -> design-reviewer]` Numeric geometry (36px cells, 220ms motion) and
  colour tokens live in `src/render/tokens.ts` and `src/render/templates/layout.ts`. Colour is
  never the sole signal: the challenger lane is dashed, unreachable nodes carry a text badge,
  and pointers carry labels.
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

## Open (Phase 1)

- `[feedback-engineer -> pack-author / vta-core]` Spec section 11 forbids literal digits in
  notes but does not say whether a digit inside a `{placeholder}` token counts. Stricter reading
  taken: a digit outside a placeholder rejects the note; a digit inside `{name}` belongs to the
  placeholder and is allowed. If placeholder names must also be digit-free, tighten
  `noteHasLiteralDigit` in `src/narration/notes.ts`.

- `[feedback-engineer -> pack-author]` The spec gives no payload shape for stack/queue `push`
  and `pop`, and `enqueue`/`dequeue` are shared with BFS. Narration reads `value` first, then
  `item`, for stack/queue and reads `node` first for queue events. If packs standardise on a
  different field, update `src/narration/templates.ts`.

- `[feedback-engineer -> fork-engineer / stage-ui]` Prediction outcome grading uses
  `Run.status === "completed" && Run.failure === undefined` as "still passes"; learn does not
  re-run an oracle. Divergence grading computes the first differing event type/payload locally
  (`firstDivergenceSeq`) because `src/fork` does not exist yet. When `src/fork` ships, callers
  may swap in its `firstDivergence`, but the learn API and result shape stay the same.

- `[feedback-engineer -> stage-ui]` "Weak concept" has no threshold in the spec. Conservative
  reading taken: any incorrect attempt marks its `kind` weak; up to two kinds are shown, ordered
  by wrong count then attempt count. All-correct logs produce no summary.

## Phase 2 — fork-engineer

- `[fork-engineer -> vta-core / orchestrator]` `RunTree` is `{ runs, rootId }` plus fork-lane
  metadata `pinned: string[]`, `order: string[]` (insertion order, oldest first) and
  `setups: Record<runId, RunSetup>`. The first two are needed for pruning; `setups` retains the
  pack/interpreter options so `fork(tree, runId, seq, edit)` can resume without the caller
  repeating them. The type is structurally a superset of the vta `RunTree`, so it remains
  assignable. `setups` is runtime data and is not serialised into a `Run`.

- `[fork-engineer -> orchestrator]` "Max 4 live branches; oldest non-pinned branch pruned" is
  read as: the root is the trunk and does not count, so at most four non-root runs are kept.
  Pruning prefers leaves (never orphaning a surviving child), then falls back to the oldest
  non-pinned run; a pinned run is never pruned. `pinRun(tree, runId)` toggles the pin. If the
  limit is meant to include the root, change `MAX_LIVE_BRANCHES` handling in `src/fork/tree.ts`.

- `[fork-engineer -> orchestrator]` Data fork stricter reading: the data edit is materialised
  into the run input (the `data` override is still recorded for identity/telemetry), then the
  program is replayed from the nearest 50-event checkpoint at or before `seq` on that edited
  input. This guarantees the contract's "equals a fresh run on the edited input" and keeps the
  run replay-valid: a resumed world edit with the original `initial_state` would fail replay
  pre-state checks. If a fork must inherit the parent's exact prefix and only change events
  after `seq`, the trace needs a `write` event (or an edited initial state) to encode the edit;
  that is a contract decision, not a fork-local one.

- `[fork-engineer -> lang-author]` Decision fork uses `tick()` until `builtinCalls === n`, then
  injects the decision override into the serialized `InterpreterState.overrides` and calls
  `resumeInterpreter`, replacing an existing override at the same call index. This produces the
  same events as a fresh run with that override and changes only events at or after call `n`.

- `[fork-engineer -> validator-tester / stage-ui]` Code fork (`rerun`) restarts at step 0, sets
  `parent = { runId, seq: 0 }`, materialises data overrides into `input`, and drops decision
  overrides (their call indices belong to the old program). `Run.algo` becomes the matching pack
  program id, else the parent's algo. `baselineRun(challenger, reference, options)` runs the
  reference on `effectiveInput(challenger)`; `compareToBaseline` returns
  `firstDivergence(challenger, baseline)`.

- `[fork-engineer -> validator-tester / feedback-engineer]` `runChecks(source, pack, options)`
  uses N = 50 seeds starting at `seedOffset` (default 0), validates with the pack oracle and
  reducers (no invariants, per spec section 5), and returns `{ ok, passes, total }` or the first
  failing input plus a greedy same-code shrink. Callers editing a non-shipped program should
  pass `options.algo` so the pack oracle knows its oracle class; the default resolves the
  source to a shipped entry, then the first program id.

- `[fork-engineer -> feedback-engineer]` Trust labels: `Fails: <reason> @ step k` uses the
  validator's `seq` as `k` (not `summary.steps`). "Never upgrade" is implemented with a rank
  (Reference < Passes < Fails < Error < Stopped); `labelRun` folds a run's own error/failure into
  any reference/check evidence. A clean run with no evidence is labelled
  `Passes checks (0 inputs)` rather than overclaiming.

- `[fork-engineer -> orchestrator]` Failure explanations are pure templates keyed by
  validator/oracle/interpreter `code`; `expected`/`actual` are appended only for codes where
  they are meaningful, truncated deterministically. No LLM and no message text is trusted.

### Phase 2 — validator-tester contract notes (fork suite)

- `[validator-tester -> fork-engineer / orchestrator]` Spec section 6 does not define an
  out-of-range fork seq. The tests take the conservative reading: a negative or fractional
  `seq` throws; a `seq` past the last event on a data fork is fresh-run-equivalent and records
  `parent.seq` as given; a decision override naming a builtin call that never occurs is a no-op
  (events equal the parent). Please confirm or tighten the spec.

- `[validator-tester -> fork-engineer / orchestrator]` "Max 4 live branches; oldest non-pinned
  pruned" is undefined when every live branch is pinned. With four pinned branches, `addRun`
  prunes the newly created fifth branch (the only unpinned leaf) immediately, so a successful
  `fork` can have no surviving new run. The suite does not pin this case; the spec should say
  whether the cap or the pin wins.

- `[validator-tester -> fork-engineer / stage-ui]` A decision fork's real resumption point is
  `edit.atBuiltinCall`, not the `seq` passed to `fork` (that `seq` is only stored in
  `parent.seq`). Builtin-call indices and event seqs coincide only when there are no `call`,
  `return` or `checkpoint` events. Tests compute `atBuiltinCall` by excluding those event types;
  callers should not pass an event seq blindly.

- `[validator-tester -> orchestrator]` Fork suite is green: 12 tests in
  `tests/fork/fork.test.ts` cover data-fork equality, decision-prefix isolation, code-fork
  restart/baseline, divergence seq, parent immutability, out-of-range seq, the four-branch cap
  with pinning, label monotonicity, check-run N=50/shrink determinism, and template-only
  explanations. Full suite 634 passed; typecheck clean.

## Phase 5 — lang-author (red-team E9-E14 fixes)

- `[lang-author -> red-team / vta-core]` E9-E11 fixed in `src/lang`. `InterpreterState.globals`,
  every `CallFrame.env` (including `<main>`) and `Program.functions` are null-prototype objects;
  `lookupVar`/`runIndexAssign` and the parser's duplicate-def check use `Object.hasOwn`. Resume
  rebuilds the null prototype after `JSON.parse`. `let __proto__ = 5`, `def __proto__(x)` and
  `def constructor(x)` now bind, parse and run without touching `Object.prototype`.
- `[lang-author -> vta-core / red-team]` E13/E14: the interpreter now emits `call.depth` equal to
  the user call-stack length before the push and `return.depth` equal to the frame it closes, so
  the first user call is depth 0 (previously 1). `maxCallDepth` now admits depths `0..limit-1`
  (still `limit` nested user frames). This matches core `reduceCall` (`depth === stack.length`)
  and `reduceReturn` directly. With the pack reducers alone, core replay still appends
  `call_stack: []` to the replayed state, which the interpreter's `final_state` does not carry,
  so the two `tests/red-team/stage-handoffs.test.ts` depth probes stay green until vta-core's
  final-state tolerance lands.
- `[lang-author -> validator-tester / red-team]` `src/lang/lang.test.ts` now asserts the 0-based
  call depth and return unwind order, plus prototype-shaped identifiers and a serialize/resume
  round trip. All 20 hostile sandbox programs still end `completed`/`error`/`limit` with no throw
  and no global or prototype pollution.
## Phase 5 — fork-engineer design fixes

- `[fork-engineer -> validator-tester / orchestrator]` Pinned-branch cap resolved (red-team E12,
  and the open Phase 2 question above): `fork` never drops the run it just added. Pruning prefers
  leaves among the unpinned branches excluding the new run; if every other live branch is pinned
  the cap is exceeded (5 live branches with 4 pinned), and all pinned runs survive. The four-branch
  cap still holds whenever at least one other branch is prunable.

- `[fork-engineer -> stage-ui]` Zero-evidence labels: `labelRun(run)` with no reference/check
  evidence now returns the neutral `Not checked` (and `checksLabel` maps a 0-input success to the
  same). It is never success evidence. `TrustLabel` in `src/vta/types.ts` does not yet list this
  member, so `src/fork/labels.ts` casts until vta-core widens the union. `combineLabels` treats
  `Not checked` as an identity rank: it never upgrades or downgrades another label, so the
  never-upgrade rule is unchanged.

- `[fork-engineer -> stage-ui / vta-core]` Human step rendering: verdict sequences stay 0-based
  everywhere in the contract (`ValidationError.seq`, `Failure.seq`, event `seq`). Only display
  shifts: `explainFailure().step`, `explainFailure().sentence`, `failureLabel` and `checksLabel`
  now render `seq + 1`. When a failure carries `input` (a `runChecks` failure), the sentence reads
  `On check input <values>, step <n>: <reason>.`; `explainCheckFailure(check)` attaches the input
  from a `CheckFailure`, and `formatCheckInput` is exported for callers that render it directly.
  `src/app/run-session.ts` should switch its `failureFor` call to `explainCheckFailure` for the
  check-input form.

- `[fork-engineer -> stage-ui / vta-core]` Validation evidence in labels (red-team E24/E25):
  `RunLabelOptions.validation` and the `LabelEvidence` `{ kind: "validation" }` member are new.
  A failed `validateRun` result folds in at `Fails` rank, so a tampered replay-invalid trace can no
  longer stay `Reference` or `Passes checks`. A passing validation adds no evidence. Stage-ui's
  `labelOf`/`labelForRun` should pass the run's `validationOf(run)` result (E26 remains stage-ui).
  `combineLabels` is unchanged and still never upgrades.

- `[fork-engineer -> stage-ui]` Checks now carry pack execution options (red-team E18-E23):
  `runChecks` builds `executeRun` options with `pack.builtins`, `pack.reducers`, the resolved algo,
  range params and limits, and validates with the same reducers plus limits. `executeRun` already
  takes `initState` from `options.pack`, so checks no longer need a stage-ui workaround. Sorting
  program ids (`bubble_sort`, `insertion_sort`, `merge_sort`, `quick_sort`) get the deterministic
  per-seed Fisher-Yates shuffle ported from the Workbench, so a compare-only sort cannot pass 50
  already-sorted generator inputs. `CheckResult` shape is unchanged. Remaining reference-program
  failures through `runChecks` are the separate vta-core/pack-author escapes: E13 call depth
  (merge/quick) and E15-E17 shared payload schema (stack/queue, graph).

- `[fork-engineer -> stage-ui]` baselineRun/compareToBaseline contract (handoff #5). The contract
  baseline (spec section 1) is still `baselineRun(challenger, reference)` = the reference program on
  the challenger's effective input after data edits. For a data fork the useful display lane is the
  parent before the edit. `baselineLanes(challenger, reference, options, parent)` returns both:
  `{ reference, previous }`, where `previous` is `preEditBaseline(challenger, parent)` (the parent
  when the challenger carries a data override, else `null`). `compareToBaseline` is
  baseline-agnostic: pass either `lanes.reference` or `lanes.previous`. Existing `baselineRun` /
  `compareToBaseline` signatures and behaviour are unchanged, so Stage UI can replace its manual
  `edit.kind === "data" ? parent : baselineRun(...)` branch with `baselineLanes(...).previous ??
  lanes.reference`.
## Phase 5 — vta-core red-team fixes

- `E1-E3` (deleted/duplicated state-neutral `compare`, duplicated `not_found`) are an
  **accepted limitation of replay validation**. A state-neutral event asserts no post-state, so if
  it is removed or duplicated *and the remaining `seq`/`event_id`/`event_count` are regenerated
  consistently*, replay cannot tell the trace from the one the program emitted. Detecting it needs
  program re-execution (`src/lang`), which `src/vta` deliberately does not import: replay
  verification is **not** program equivalence. The stricter reading is kept — no other check was
  weakened — and the Phase 5 red-team fixtures happen to be rejected at the replay stage only
  because their `renumber` helper leaves `event_id` stale (E6); with regenerated ids they pass.

- `E8` fixture note: `tests/red-team/trace-mutation.test.ts` assigns
  `run.final_state = cloneJson(withProto)` where `withProto` is built from `base.initial_state`,
  so its expected final state is the unsorted input and cannot equal the replayed (sorted) state
  even with the `__proto__` clone fixed. `cloneValue` now defines own properties (and preserves
  the transient call-stack symbol) so an own `__proto__` key survives replay; a corrected fixture
  using `base.final_state` validates cleanly (see the Phase 5 report).

- `E13/E14` call depths: `reduceCall` accepts both emitter conventions (`depth === stack.length`
  for 0-based, `depth === stack.length + 1` for 1-based) and `reduceReturn` mirrors them,
  anchored to the matching call frame. The call stack is transient symbol-keyed replay
  bookkeeping, so it no longer leaks a `call_stack: []` field into a replayed `final_state` that
  the interpreter never declared.

- `E15-E17` shared payloads: `enqueue`/`dequeue` accept `node` or `value`; `discover` allows
  `to: null` and an optional boolean `result`; `push`/`pop` accept `value` or `node` (nullable on
  `pop`/`dequeue` for an empty container). Exactly one of the alternative keys is required and
  unknown fields are still rejected.

## Final status (Phase 5)

- All Phase 1/2 design questions are resolved by the merged implementations; see the per-lane
  sections above.
- Red-team E1–E3 remain accepted limitations: replay verifies state transitions, not program
  equivalence of state-neutral events (`compare`, duplicate `not_found`). No integrity escape
  remains; see `tests/red-team/ESCAPES.md`.
- The legacy `apps/web` was not moved (user stopped the move); it is recorded as legacy in
  `docs/REPO_STATE.md`, and `build:web`/`Dockerfile.web` build the new root app.
- The second design-review pass was stopped by the user; orchestrator verification is recorded in
  `REVIEW.md`.

# Handoffs

## Phase P1 — cinema core (offline shell)

[from cinema-core -> stage-ui, api-builder]

Built `src/cinema/{script,segments,keys,clock,client,export,telemetry}.ts` plus tests and
`src/cinema/fixtures.ts`. No app, render, vta, fork, study or other docs were touched; only
`types.ts` was extended with fixed version/canvas/drift/speed constants.

Contract decisions worth wiring against:

- **Frames/timeline.** `buildCinemaScript` emits `events.length + 1` frames. Frame `seq` is the
  state after `seq` events and carries `events[seq - 1]`; frame 0 is the initial state with
  `durationMs = 0`. Frame `startMs` is absolute (script) and equals the start of that frame's
  transition; segments rebase it. `stateHash = canonicalHashSync(stateAt(run, seq))`.
- **Segments.** Greedy split at 10 events / 5000 ms. Each segment replays a source frame (state
  before its first event, rebased to 0) plus its transitions. `segment.startMs` is the global
  start. `CinemaSegment.key = segmentKey({schema, renderer, template, theme, layout, recipes, fps,
  width, height, stateBefore, events})`; `stateBefore` is the canonical state hash, so equal
  prefixes share keys and forks reuse the pre-divergence prefix. `prefetchOrder` coalesces by key.
- **Manifest event times.** `eventTimesMs` are segment-relative and publish each `seq` exactly
  once: transitions are frames `startSeq + 1 .. endSeq`; only the first segment also publishes
  `seq 0`. Clock helpers add `segment.startMs` before mapping.
- **Clock.** Semantic ms only; inject `ClockScheduler` for tests. `syncTo(observedMs)` returns
  `{driftMs, resynced}` and snaps when `|drift| > 100 ms` (`CINEMA_DRIFT_RESYNC_MS`). Speeds are
  exactly 0.5 / 1 / 1.5 / 2; anything else throws `RangeError`.
- **Client.** `createCinemaClient` injects `fetch`, timeout, poll interval/count and sleep. Health
  never throws (`{ok, ms, info|error}`); segment/export calls throw `CinemaClientError` with
  `code: offline | timeout | http | invalid | job_failed | job_cancelled`. `buildManifest(script,
  segments, baseUrl, {cachedKeys})` creates immutable refs with `/v1/segments/{key}.mp4|.jpg`.
- **Export.** `exportAvailability` gates on non-empty key + URL (and `requireCached` for offline).
  `buildExportRequest` throws `CinemaExportError("incomplete")` with `missingKeys`. `downloadExport`
  takes injectable object-URL/anchor deps; the default is the only DOM touch.
- **Telemetry.** `createTelemetry()` records the existing `CinemaTelemetryEvent` union, exposes a
  summary (`ttffMs`, `cacheHits`, `segmentsRequested`, `forkUpdates`/`forkReused`, `driftMs`,
  `driftEvents`, `droppedFrames`, `exportCount`/`exportMs`/`exportBytes`, health counters),
  `subscribe`, `toJSON` and `clear`.

Open for later phases: the service must accept the manifest/export shapes above; the Workbench
must log `first_frame`, cache hits, `fork_update`, `playback_drift`, dropped frames and exports into
one telemetry instance, and keep the SVG path running when `health()` is offline.

## Phase 5 — data-fork checkpoint semantics (prefix reuse)

- `[fork-engineer -> cinema / stage-ui / validator-tester]` This supersedes the Phase 2 note that a
  data fork materialises the edit and replays from 0. For a data fork at `seq`, let
  `c = floor(seq / 50) * 50` (the nearest checkpoint at or before `seq`). The child now keeps
  `parent.events[0..c)` verbatim, encodes the edit as a `write {index, old_value, new_value}` event
  at `seq c`, then appends the resumed suffix. `firstDivergence(parent, child)` is therefore `c`
  (>= the checkpoint), not `0`; cinema segments before the fork keep identical keys. The edit is
  applied to the checkpoint world with both `array` and `arr` aliases kept in sync, and nested data
  forks reconstruct the parent at `c` by replaying its lineage from the era root (root or last code
  fork), applying ancestor data edits at their own checkpoints (including their write events) so
  event indices and state match the parent. The run `input` remains the edited input and
  `overrides` keeps the data override, so `runIdSync` identity and the baseline lane are unchanged.
  A checkpoint-0 fork (`seq < 50`) and a fork past the end still use the fresh-run-on-edited-input
  rule. The parent is never mutated.
- Known consequence: the array oracle starts from `run.input`, so postcondition validation of a
  checkpoint fork can report `not_sorted`/`compare_pre_state` even though replay is valid (the
  synthetic write makes replay and `stateAt` valid). Data forks are what-if lanes; the Workbench
  should not treat their postcondition result as learner-code evidence, and should keep showing the
  pre-edit parent as the comparison lane.

## Phase P2 — systems packs, Calm Glass, Cinema templates

- `[orchestrator -> pack-author / lang-author]` `BuiltinSpec.eventType` is now
  `EventType | null`. A pack builtin with `eventType: null` is a pure query: it
  returns a value and emits no event. The v1.2 event catalogue is unchanged; the
  new systems packs reuse `enqueue`/`dequeue`/`write`/`visit`/`found`/`read`/
  `not_found`/`compare`/`probe` with pack reducers. If a future pack needs a new
  event type, update `docs/vta-spec.md`, `src/vta`, `src/narration` and the
  Python schema together.
- `[pack-author -> stage-ui / primitives-builder]` State conventions for the new
  packs: `os_scheduling` uses `time`, `quantum`, `quantumLeft`, `processes`,
  `ready`, `current`, `gantt`, `completed`; `page_replacement` uses `frames`,
  `loadedAt`, `lastUsed`, `references`, `cursor`, `hits`, `faults`, `history`;
  `btree` uses `root`, numeric-id `nodes` (`{id, keys, children, leaf}`),
  `visited`, `activeNode`, `activeKey`, `activeChild`, `foundKey`,
  `lastInserted`, `lastSplit`. The scene adapters read these names only.
- `[pack-author -> stage-ui]` New input text formats: scheduling
  `id arrival burst, ... | quantum n`; paging `frames n | refs a, b, ...`; B+ tree
  `keys ... | target n | insert n`. `run-session` parses these forms; the default
  JSON path remains for unknown packs.
- `[orchestrator -> design-reviewer]` `docs/DESIGN.md` now permits the Calm Glass
  chrome layer (`src/app/glass.css` + tokens). The slop scanner exempts only
  those files for gradient/glass/shadow rules. Data viz stays flat. A design
  review should treat the glass layer as intentional, not a violation.
- `[orchestrator -> validator-tester]` The B+ tree oracle accepts a visited path
  that starts at the pre-insert root when a split adds a new root above it; the
  path must still be a parent-child chain ending at a leaf and must have the
  expected depth. This was needed for the shipped insert program and the
  break-code sweep; if the trace shape changes, update the oracle and the
  swap/promote marker with it.
- `[orchestrator -> stage-ui / cinema]` The Cinema pane now collapses to a
  compact offline card when `/healthz` is unreachable, and the stage split drops
  to one column via `:has`. The dashboard SVG templates scale to their lane
  (`width="100%"`) instead of clipping. Present mode hides editor/inspector.
- `[orchestrator -> cinema]` The in-app `<video>` no longer attaches a VTT
  `<track>`; the MP4 already carries the narration caption. VTT generation is
  retained for exports. This removes the duplicated caption seen in the pane.
- `[orchestrator -> all]` Manim remains optional. The local renderer service
  reports its active backend in `/healthz`; the Pillow backend renders the same
  `FramePlan` when Manim is absent. No deployment/Docker change was made.

- `[orchestrator -> stage-ui / fork-engineer]` Known limitation: the fork
  engine's `data` edit is defined over a numeric `arr`/`array`, and the systems
  packs store their editable world in `processes`, `references` or a B+ tree.
  The fork popover therefore offers code edits (and B+ tree decision flips)
  rather than "change a value" for those packs. If data forks are wanted for
  systems, extend `src/fork` with a pack-provided data edit adapter rather than
  faking an `arr` alias that the replay state does not use.

## Phase P3 — concurrency, per-step explanation, motion controls

- `[concurrency -> vta-core / stage-ui]` The concurrency pack reuses
  `checkpoint` (`snapshot_id` `begin:<id>` / `focus:<id>`), `read`, `write`,
  `enqueue`/`dequeue` (lock/unlock) and `visit` (commit). The reducer records
  the schedule; `focus` emits no separate schedule op. The oracle rebuilds the
  conflict graph and final values independently and also checks the program's
  intended read/write/lock shape.
- `[concurrency -> validator-tester / red-team]` A lock or focus reorder that
  preserves final variables, commit statuses and conflict graph is treated as a
  semantically equivalent mutant in the mutation sweeps; schedule order alone
  is presentation. If the trace contract later makes lock order semantic, remove
  that normalization and tighten the oracle.
- `[stage-ui -> pack-author]` The step panel now shows what happened (`narrate`),
  why it matters (`whyFor` in `src/narration/explain.ts`) and the next event. Pack
  line notes should cover control lines (`focus`, `begin`, unlock) so the
  generic event template is not used where it would mislead.
- `[stage-ui -> renderer]` Speed = clock cadence; Motion = transition duration
  (`--motion-scale`). Primitives animate CSS transforms so identity is preserved
  across steps. The Manim scene groups planned frames by `step_index` and plays
  `Transform`/`FadeIn`/`Circumscribe` per semantic step.
- `[design -> all]` `--data-1..5` are golden-angle categorical identity tokens
  (blue, teal, ochre, berry, ink); they never mean pass/fail. Labels always
  accompany them. `--phi` is used only for display proportions, not dense data.

- `[fork-engineer -> stage-ui / pack-author]` Data forks are now pack-specific:
  `Pack.dataEdit` exposes `values/labels/apply`, and `forkData` creates a fresh
  resumed run on the edited input when that adapter is present (the array path
  keeps checkpoint prefix reuse). Every shipped pack defines one. The popover
  shows the value's label. Decision forks are available where a comparison is
  meaningful (arrays, graph, B+ tree, SJF, page victim); other systems topics
  use code/value edits.
- `[orchestrator -> paper]` `npm run metrics` is the reproducible reference
  corpus measurement. It reports completion/replay/oracle acceptance, not
  learning. `docs/METRICS.md` separates learnt outcomes from corpus validity.
