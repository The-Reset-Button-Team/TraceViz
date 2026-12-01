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
  `canonicalJson|canonicalStringify|stableStringify`, `hashCanonical|hashTrace|hash` (sync or
  Promise), `applyEvent|reduce`, `validateRun|validateTrace|validate(run, pack?)`,
  `stateAt(run, seq)`, `firstDivergence(a, b)`, and the three oracles
  `isSortedPermutation(original, result)`, `binarySearchOracle(sorted, target, index)`,
  `bfsDistances(graph, start)`. Oracles may return a boolean or `{ ok: boolean }`. If a
  signature differs, tell the orchestrator; the tests fail loudly rather than skip.

- `[validator-tester -> vta-core]` `stateAt(run, k)` may return the state before or after
  event `k`; the replay test accepts either but requires one convention for every `k`.
  `checkpoint` events are treated as state-neutral during replay (per the Phase 0 handoff).

- `[validator-tester -> vta-core]` `bfsDistances` tests assume a directed graph
  `{ nodes: string[], edges: [from, to][], start }` and compare only reachable distances
  (unreachable may be absent, -1 or Infinity). The spec does not say directed vs undirected;
  the legacy `packages/algos/src/graph.ts` builds directed adjacency.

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

## Resolved
_(none yet)_
