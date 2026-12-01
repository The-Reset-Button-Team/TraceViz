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
