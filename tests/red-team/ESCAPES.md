# Red-team escapes — Phase 4 / Phase 5

Branch: `worktree-agent-af72b39ea6de4fa2e`
Worktree: `C:\Users\impro\Dev\TraceViz\.claude\worktrees\agent-af72b39ea6de4fa2e`
Base merged: `feat/fork-and-break` (`8d8db1e`, includes Phase 5 fixes `e490119` / `b8055b8`)
Scope: `tests/red-team/**` only. No `src/**` edits, no pushes.

## How to read this

`tests/red-team/*.test.ts` asserts safe behaviour. Remaining escapes are encoded
as `it.fails(...)`: the safe assertion currently fails, so the test passes; if
an owner fixes the escape the test turns red, which is the signal to promote it
to a normal test. Every other test is a green normal assertion.

- Red-team suite: **134 tests across 8 files — 131 safe assertions, 3 escapes.**
- Full suite (`corepack pnpm test`): **62 files / 803 tests passed.**
- `corepack pnpm typecheck`: clean.
- Break-the-Code sweep: **650 mutants** (13 reference programs × 50) on 200
  inputs each; all flagged or proven equivalent.

## Attack volume

| Category | Attack cases |
|---|---|
| Trace mutation | 32 tests, ~35 payload variants |
| Semantic-but-wrong | 8 |
| Interpreter sandbox | 20 hostile programs + 4 identifier cases + resume/determinism |
| Packs / recursion / welcome | 18 (incl. 4 query classes, 50k-char search) |
| Forks | 12 tests, incl. 100 rapid forks and pin-all |
| Break the Code | 650 mutants × 200 inputs = 130,000 mutant executions |
| UI trust | 13 |
| Stage handoffs | 12 |

At least **831 distinct attack invocations** (134 test cases + 650 mutants +
100 rapid forks + looped variants).

## Remaining escapes (3)

All three are the same accepted limitation: replay-verification is not program
equivalence. A state-neutral event can be deleted or duplicated and the trace
still replays to the declared final state. They are *not* integrity failures
(seq, ids, event ids, counts and hashes are now all checked), so no consumer
can be tricked into wrong state; they only mean the event stream is not proven
to be exactly what the program emitted.

| # | Attack input | Why it slipped | Owner | Suggested fix |
|---|---|---|---|---|
| E1 | Delete a `compare` event, renumber `seq`/`event_id`, fix `event_count` | `compare` is state-neutral and its payload pre-state still holds, so replay cannot see a missing event | vta-core | Re-execute the program and compare the emitted stream, or document replay-verification as state equivalence only |
| E2 | Duplicate a `compare` event, renumber | Same: a duplicated neutral event replays cleanly | vta-core | As E1 |
| E3 | Duplicate a `not_found` event, renumber | `not_found` only sets `found: null`, so it is idempotent | vta-core | As E1 |

Note: `helpers.renumber()` now regenerates `event_id` (`ev_NNNN`), so these
three are no longer detected incidentally by the E6 id check; they are true
replay limitations.

## Fixed in Phase 5 (promoted to green assertions)

| # | Was | Fix |
|---|---|---|
| E4 | `summary.steps` could be lowered freely | validator requires `steps >= event_count` |
| E5 | `run.id` hash was never recomputed | canonical 64-hex ids are recomputed from `{program,input,overrides}` |
| E6 | `event_id` could change/duplicate | replay requires `ev_NNNN` at `seq` and uniqueness |
| E7 | out-of-range `mark_sorted` accepted | arrays reducer/validator now bounds the index |
| E8 | own `__proto__` state key was dropped by replay | `cloneValue` defines an own data property; corrected fixture uses a zero-event run |
| E9 | `__proto__` identifier did not bind | null-prototype interpreter envs/globals + own-property lookup |
| E10 | `def __proto__` rejected as duplicate | parser uses own-property duplicate check |
| E11 | `def constructor` rejected | same parser fix |
| E12 | pinned-branch fork silently dropped the new run | `prune` never prefers the just-added run; cap may exceed when all others are pinned |
| E13/E14 | recursive reference runs failed replay (call depth 0 vs 1) | interpreter emits 0-based depth; core accepts 0-/1-based; call stack kept transient |
| E15 | stack/queue `enqueue`/`dequeue` `{value}` rejected by schema | schema accepts exactly one of `node｜value` |
| E16 | graph `discover {from,to,result}` / `to:null` rejected | schema allows nullable `to` and optional boolean `result` |
| E17 | graph `push`/`pop` `{node}` rejected | schema accepts exactly one of `value｜node` |
| E18-E22 | `runChecks` missed `pack.builtins`/`pack.reducers` | checks now pass pack execution options and limits |
| E23 | sorted `generateInput` let a no-op sort pass 50 checks | checks deterministically shuffle sorting inputs |
| E24/E25 | tampered completed run kept Reference/Passes | `labelRun` accepts validation evidence; a failed `validateRun` folds in at `Fails` |
| E26 | `labelForRun` ignored validation | resolves the owning pack and folds a `validateRun` failure into the label |

UI label contract after Phase 5: zero evidence is the neutral **“Not checked”**
(never success evidence); a data fork of unchanged reference source is
**“Reference code, edited input”**; a completion-plus-failure is
**“Fails: <reason> @ step k”** where `k` is the 1-based human step (`seq + 1`).
`combineLabels` still never upgrades. The never-overclaim tests pass validation
evidence explicitly (E24/E25) or go through `labelForRun` (E26).

## Attacks handled (highlights)

- Every one-value event corruption (`compare`, `swap`, `read`, `write`, probes),
  event reordering, stateful delete/duplicate, `final_state`-only edits,
  `event_count`, `steps`, run id, event ids, negative/out-of-range indices,
  NaN/Infinity/strings, unknown run/event/payload fields, unknown event types,
  `__proto__` payload keys and own `__proto__` state keys.
- `stateAt` clamps integer bounds, throws on non-integers; `firstDivergence`
  reports the first changed event.
- Wrong answers: BFS operation order labelled DFS (and vice versa), duplicate
  visits, unreachable-left-out, wrong binary-search index, non-permutation sort.
- Linked lists: cycles, null dereference, unknown ids, lost nodes, extra
  unreachable allocations. Welcome search: empty/gibberish/injection/50k-char
  queries return honest `none` without throwing.
- Forks: 100 rapid forks keep ≤4 live branches and the root; failed runs fork
  cleanly; parents never mutate; pinned branches all survive.
- Sandbox: 20 hostile programs (infinite loop, 1e12 range, overflow, JS-looking
  strings, unicode, 20k-token line, mutual recursion, deep nesting) end cleanly
  with no throw, no global leak and no prototype pollution.
- Break the Code: all 650 mutants flagged with a reason or proven equivalent on
  200 inputs (130,000 executions).

## Commands and results

```text
corepack pnpm vitest run tests/red-team
  8 files, 134 tests passed

corepack pnpm test
  62 files, 803 tests passed

corepack pnpm typecheck
  clean (4 tsconfig projects)
```
