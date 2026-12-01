# Red-team escapes — Phase 4

Branch: `worktree-agent-af72b39ea6de4fa2e`
Worktree: `C:\Users\impro\Dev\TraceViz\.claude\worktrees\agent-af72b39ea6de4fa2e`
Base merged: `feat/fork-and-break` (`dabcbf7`)
Scope: `tests/red-team/**` only. No `src/**` edits, no pushes.

## How to read this

`tests/red-team/*.test.ts` asserts safe behaviour. Escapes are encoded as
`it.fails(...)`: the safe assertion currently fails, so the test passes; if an
owner fixes the escape the test turns red, which is the signal to promote it to
a normal test. All other tests are green normal assertions.

- Red-team suite: **133 tests across 8 files — 107 safe assertions, 26 escapes.**
- Full suite (`corepack pnpm test`): **62 files / 772 tests passed.**
- `corepack pnpm typecheck`: clean.
- Break-the-Code sweep: **650 mutants** (13 reference programs × 50) on 200
  inputs each; all flagged or proven equivalent.

## Attack volume

| Category | Attack cases |
|---|---|
| Trace mutation | 31 tests, ~34 payload variants |
| Semantic-but-wrong | 8 |
| Interpreter sandbox | 20 hostile programs + 4 identifier cases + resume/determinism |
| Packs / recursion / welcome | 18 (incl. 4 query classes, 50k-char search) |
| Forks | 12 tests, incl. 100 rapid forks and pin-all |
| Break the Code | 650 mutants × 200 inputs = 130,000 mutant executions |
| UI trust | 12 |
| Stage handoffs | 12 |

At least **830 distinct attack invocations** (133 test cases + 650 mutants +
100 rapid forks + looped variants).

## Escapes (26), with owner and suggested fix

### Trace mutation (8)

| # | Attack input | Why it slipped | Owner | Suggested fix |
|---|---|---|---|---|
| E1 | Delete a `compare` event, renumber `seq`, `event_count` | `compare` is state-neutral and its payload pre-state still holds, so replay cannot see a missing event | vta-core | Re-execute the program and compare the emitted stream, or state explicitly that replay-verification is not program equivalence |
| E2 | Duplicate a `compare` event, renumber | Same: a duplicated neutral event replays cleanly | vta-core | As E1 |
| E3 | Duplicate a `not_found` event, renumber | `not_found` only sets `found: null`, so it is idempotent | vta-core | As E1 |
| E4 | Change only `summary.steps` (e.g. 60000 → 0) | Steps are never cross-checked against events/execution | vta-core | Recompute steps or validate a monotone bound derivable from the trace |
| E5 | Change only `run.id` (the canonical hash) | The validator never recomputes `runIdSync(program,input,overrides)` | vta-core | Compare `id` to the canonical hash when it is a 64-hex digest |
| E6 | Change or duplicate `event_id` | Any non-empty string is accepted; `ev_NNNN` format and uniqueness are unchecked | vta-core | Require `event_id === "ev_" + seq padded` and uniqueness |
| E7 | `mark_sorted` index 99 on a length-3 array + matching `final_state.sorted` | The arrays pack reducer does not bounds-check `index` (the core reducer does) | pack-author (arrays), vta-core | `requireIndex(array, index)` in the arrays `mark_sorted` reducer (and/or validate mark bounds in the oracle) |
| E8 | Valid run whose `initial_state`/`final_state` carries an own `__proto__` JSON key | `cloneValue` copies with `copy["__proto__"] = …`, which invokes the prototype setter, so replay loses the key and `final_state` mismatches | vta-core | Use `Object.defineProperty`/`Object.create(null)` in `cloneValue`; move `__proto__` handling into canonical JSON |

### Interpreter sandbox (3)

| # | Attack input | Why it slipped | Owner | Suggested fix |
|---|---|---|---|---|
| E9 | `let __proto__ = 5` then `if __proto__ == 5 …` | `frame.env`/`globals` are plain objects; assigning `__proto__` hits the setter, lookup returns `Object.prototype` | lang-author | Use `Object.create(null)` for `env` and `globals` (or a `Map`), and `Object.hasOwn` in `lookupVar` |
| E10 | `def __proto__(x) … end` | `this.functions` is a plain object; the duplicate check sees `Object.prototype.__proto__`, so a fresh definition is rejected | lang-author | `Object.hasOwn(this.functions, name)` and a null-prototype function table |
| E11 | `def constructor(x) … end` | Same plain-object bug via `Object.prototype.constructor` | lang-author | Same as E10 |

All 20 hostile programs (infinite loop, 1e12 range, overflow, JS-looking strings,
unicode, 20k-token line, mutual recursion, deep nesting, …) end cleanly with
`completed`/`error`/`limit`, no throw, no global leak or prototype pollution.

### Forks (1)

| # | Attack input | Why it slipped | Owner | Suggested fix |
|---|---|---|---|---|
| E12 | Pin all 4 live branches, then `fork` | `prune` picks the only unpinned leaf — the new branch — and deletes it, so a successful `fork` returns a tree without the run it just made | fork-engineer | Resolve the HANDOFF open question: reject the fork when no branch is prunable, raise the cap, or prune the oldest pinned branch; never silently drop the new run |

Other fork attacks handled: parent immutability, data-fork fresh-run equality,
never-called decision override, out-of-range seq, failed-parent forks, bad data
edits, 100 rapid forks (cap 4, root intact), oldest-non-pinned pruning.

### Stage-UI handoffs (11)

| # | Attack input | Why it slipped | Owner | Suggested fix |
|---|---|---|---|---|
| E13 | `validateRun(merge_sort run, {reducers: pack.reducers})` | Interpreter emits the first user `call` at depth 1; core `reduceCall` expects `depth === call_stack.length` (0) | vta-core + lang-author | Agree one convention: core `call` accepts `stack.length + 1`, or the interpreter emits depth 0 for the first user call |
| E14 | Same through `validateRun(..., {oracle})` | Same replay failure before postconditions | vta-core + lang-author | As E13 |
| E15 | Validate a `queue_enqueue_dequeue` reference trace | Shared schema requires `node` for `enqueue`/`dequeue`; stack/queue pack emits `{value}` | vta-core + pack-author | Allow `node | value` (or a pack-declared payload schema) for shared event types |
| E16 | Validate a graph BFS reference trace | `discover` carries `result` (not in schema) and `neighbors()` emits `to: null`; schema requires a node id | vta-core + pack-author | Add `result?: boolean` and allow `to: node|null` in `PAYLOAD_FIELDS.discover` |
| E17 | Validate a graph DFS reference trace | Catalogue says `push`/`pop` carry `{value}`; graph pack emits `{node}` | vta-core + pack-author | Accept `value | node` for `push`/`pop` (or split event types) |
| E18 | `runChecks(stack_push_pop.source, stackQueuePack)` | `runChecks` does not pass `pack.builtins`/`pack.reducers`, so push/pop read an empty core stack and pop emits `null` | fork-engineer | `runChecks` must pass `builtins: pack.builtins`, `reducers: pack.reducers` (or `executeRun` should default them from `setup.pack`) |
| E19 | `runChecks(graph_bfs.source, graphPack)` | Same missing pack options; core `discover` emits an off-schema payload | fork-engineer | As E18 |
| E20 | `runChecks(linked_list_reverse.source, LinkedListPack)` | Without `pack.reducers` the interpreter world never advances, so `final_state` diverges from replay | fork-engineer | As E18 |
| E21 | `runChecks(merge_sort/quick_sort.source, arraysPack)` | Same call-depth convention (E13) plus missing options | fork-engineer + vta-core | As E13/E18 |
| E22 | `runChecks(binary_search.source, arraysPack)` | Missing `pack.reducers`: live world never records `mid`, so `final_state` diverges | fork-engineer | As E18 |
| E23 | `runChecks(compare_only_bubble, arraysPack)` | `arrays.generateInput` is non-decreasing for binary search; `runChecks` does not shuffle for sorting programs, so a no-op sort “Passes checks (50 inputs)” | fork-engineer | Port `checkPackFor`’s deterministic shuffle from `src/app/run-session.ts` into `runChecks` |

Note: the Workbench (`run-session.ts`) already compensates for E13–E17 and E23
with view-only `call`/`return` reducers, `fallbackValidation`, and `checkPackFor`.
The escapes are in the public `src/vta` / `src/fork` surfaces other consumers use.

### UI trust (3)

| # | Attack input | Why it slipped | Owner | Suggested fix |
|---|---|---|---|---|
| E24 | Tamper a replay-verified reference run (change `compare.left`), keep `status: "completed"`; `labelRun(run, {reference:true})` returns `Reference` | `labelRun` folds only `run.status` / `run.failure`, not `validateRun` | stage-ui + fork-engineer | Pass validation evidence into `labelRun` (or make the session combine `labelOf` with a validation-derived failure) |
| E25 | Same tampered run with passing checks → `Passes checks (50 inputs)` | Checks are source-level evidence; the displayed run is never validated | stage-ui + fork-engineer | As E24; attach the run to the checks/label computation |
| E26 | `labelForRun(tampered, program)` from `src/app/run-session.ts` → `Reference` | It derives “reference” from source text alone | stage-ui | Fixed: `labelForRun` resolves the owning pack and folds a `validateRun` failure into the label; `labelOf` does the same for the displayed session. |

Handled trust behaviour: stopped runs stay `Stopped`, errored runs stay `Error`,
completed runs with a `failure` stay `Fails`, and `combineLabels` never upgrades.

## Attacks handled (examples)

- Every one-value event corruption (`compare`, `swap`, `read`, `write`, probes),
  event reordering, stateful delete/duplicate, `final_state`-only edits,
  `event_count`, negative/out-of-range indices, NaN/Infinity/strings, unknown
  run/event/payload fields, unknown event types, `__proto__` payload keys.
- `stateAt` clamps integer bounds, throws on non-integers; `firstDivergence`
  reports the first changed event.
- Wrong answers: BFS operation order labelled DFS (and vice versa), duplicate
  visits, unreachable-left-out, wrong binary-search index, non-permutation sort.
- Linked lists: cycles, null dereference, unknown ids, lost nodes, extra
  unreachable allocations. Welcome search: empty/gibberish/injection/50k-char
  queries return honest `none` without throwing.
- Forks: 100 rapid forks keep ≤4 live branches and the root; failed runs fork
  cleanly; parents never mutate.
- Break the Code: all 650 mutants flagged with a reason or proven equivalent on
  200 inputs (130,000 executions).

## Commands and results

```text
corepack pnpm vitest run tests/red-team
  8 files, 133 tests passed

corepack pnpm test
  62 files, 772 tests passed

corepack pnpm typecheck
  clean (4 tsconfig projects)
```
