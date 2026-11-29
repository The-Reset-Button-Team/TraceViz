---
name: trace-debug
description: Diagnose a failing or suspicious VTA trace through schema, Pydantic, replay, and final-state divergence.
argument-hint: "<trace.json> [seq]"
allowed-tools: Read Bash Glob Grep
---

Debug the trace at **$ARGUMENTS** (`<trace.json> [seq]`). Work outside-in; stop at the first layer
that fails. Do not "fix" by editing the expected result.

## 1. Run the full checker

```bash
python .claude/scripts/vta_check.py $0
```

It reports, in order: JSON Schema → Pydantic → replay → `final_state` → summary consistency.

## 2. Isolate the first bad event

```bash
python .claude/scripts/vta_check.py $0 --up-to 0
python .claude/scripts/vta_check.py $0 --up-to 5
```

Binary-search `--up-to` until replay fails. The failing `seq` is the first event whose pre-state
assertion does not match the replayed state.

## 3. Classify

| Symptom | Likely cause |
|---|---|
| Schema rejects, Pydantic accepts | JSON Schema drift — `/vta-compat-check` |
| Pydantic rejects, schema accepts | model/schema drift — `/vta-compat-check` |
| Replay fails at event N | simulator emitted stale `left`/`right`, `before`/`after`, or `old_value`; or index/queue/stack misuse |
| Replay succeeds, `final_state` differs | simulator computed final state independently — derive it from replay instead |
| Everything passes but algorithm is wrong | simulator logic bug; `validator-tester` invariant, not the trace |
| Non-contiguous seq | event emission skipped/incremented wrong; IDs must be contiguous 0..n-1 |
| Determinism check differs | unordered iteration, time, or unseeded randomness in the simulator |

## 4. Show the divergence

Replay to `N-1`, apply event `N`, and print:

- replayed pre-state at `N`
- payload's declared pre-state
- state after `N`

The mismatch should be obvious. If it is not, the event semantics are underspecified — report the
ambiguity instead of guessing.

## 5. Report

First failing `seq`, layer, event type, declared vs actual pre-state, root-cause file:line, and the
smallest fix. Do not rewrite fixtures to match a bug.
