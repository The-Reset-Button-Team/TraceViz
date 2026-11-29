---
name: add-simulator
description: Add a deterministic simulator that emits a valid VTA v1.0 trace. Use when adding a new algorithm or concept.
argument-hint: "[algorithm_id] [domain]"
allowed-tools: Read Edit Write Bash Glob Grep
---

Add a simulator for **$ARGUMENTS** (if omitted, ask for the algorithm and domain).

## 0. Gate check

1. Read `docs/vta-spec.md`. Identify which catalogue events the algorithm needs.
2. If the catalogue cannot express it (e.g. B-tree `split_node`, LRU `evict_page`), **stop** and
   hand the contract change to `vta-guardian` + `/vta-compat-check`. Do not fake the event with
   `write` or an unknown type.
3. Confirm the algorithm is deterministic and has a clear, testable output.

## 1. Write the file

Create `packages/simulators/<domain>/<algorithm_id>.py` with:

```python
from __future__ import annotations
from typing import Any

def simulate(input: dict[str, Any]) -> dict[str, Any]:
    """Return a VTATrace-shaped dict that passes schema, Pydantic, and replay."""
```

- Domain: `dsa`, `os`, `dbms` (ask if new).
- Deep-copy input; never mutate the caller's dict.
- Reject unreasonable sizes with a clear `ValueError`.

## 2. Emit events

- `seq` contiguous from `0`; `event_id` `ev_0000`, `ev_0001`, ...
- Every event carries its pre-state: `compare.left/right`, `swap.before/after`,
  `write.old_value`. This is what makes corruption detectable.
- No presentation fields. No time, no randomness unless seeded from input.
- Ordering must be stable across runs.

## 3. Derive final state, do not assert it twice

Apply your own events with `vta.reducer.apply_event` (or `replay_trace`) and use that result as
`final_state`. Then assert it equals the expected algorithm result. `summary.event_count` must
equal `len(events)`. `summary.status` is `completed` for a full run.

## 4. Ship the fixture

Add `tests/fixtures/<algorithm_id>.json` with a small, readable trace. Run:

```bash
python .claude/scripts/vta_check.py tests/fixtures/<algorithm_id>.json
python -m pytest -q
```

## 5. Hand off

- Ask `validator-tester` for spec-derived invariants and corruption tests. Do not write its tests.
- Ask `animation-builder` to add the primitive mapping if the event type is new.
- Report: algorithm, files, event count, fixture, replay result, spec ambiguity.
