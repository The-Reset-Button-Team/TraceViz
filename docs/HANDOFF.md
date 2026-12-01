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

## Resolved
_(none yet)_
