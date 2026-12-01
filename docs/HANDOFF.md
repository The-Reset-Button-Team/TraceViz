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
