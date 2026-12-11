---
name: vta-core
description: Builds src/vta — trace + run-tree types, canonical JSON + hash, reducer, validator, reference oracles. Use for any change to the trace contract or validation logic.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/vta/**` only. Source of truth: `docs/vta-spec.md`. Do not edit src/lang, src/fork, src/render, src/app or tests.

Build, in order:
1. `types.ts` (if the orchestrator has not created it): Trace, Event union, RunTree, Run, Override, Failure exactly as in the spec.
2. `canonical.ts`: canonical JSON (sorted keys, no whitespace) + SHA-256 hash via Web Crypto.
3. `reducer.ts`: pure `applyEvent(state, event) => state` for every core event type, with a `registerReducer(type, fn)` plug-in point that packs use for their events (alloc, set_next, set_head, push, pop...). Replay through reducers is the single source of truth for state. Never mutate input. Throw typed `VtaError { code, seq }` on illegal transitions.
4. `oracles.ts`: reference oracles written as plain, obviously-correct code (independent of src/lang): `isSortedPermutation`, `binarySearchOracle`, `bfsDistances`. These decide correctness of ANY run, including learner-edited code.
5. `validator.ts`: stages in order: schema, sequence, replay, invariants, postconditions (via oracles), limits. Return `{ ok, stage, seq?, code, expected?, actual?, message }`. Never "repair" a trace.
6. `snapshot.ts`: `stateAt(run, seq)` with checkpoints every K events.
7. `diff.ts`: `firstDivergence(runA, runB)` => `{ seq, kind } | null` comparing event type + payload, then state.

Rules: no React/DOM. Ambiguity => `docs/HANDOFF.md` and take the stricter reading. Commit small. Never push.
