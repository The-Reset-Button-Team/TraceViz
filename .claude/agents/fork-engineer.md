---
name: fork-engineer
description: Builds src/fork — the run tree, checkpoints, resume-from-step, data/decision forks, divergence finder, and failure explanations. Use for anything about branching timelines.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/fork/**` only. Depends on `src/lang` (interpreter, resumable state) and `src/vta` (types, validator, diff). Read `docs/vta-spec.md` (Run tree and Fork sections).

Build:
1. `tree.ts`: `RunTree` with `createRoot(program, input)`, `fork(tree, runId, seq, edit)`, `rerun(tree, runId, newProgram)`, pruning (max 4 live branches).
2. Edit kinds: `data` (change one value at step k; resume from the nearest checkpoint <= k), `decision` (override the result of one builtin call; resume), `code` (new program text; restart from step 0).
3. `baseline.ts`: the baseline lane for a challenger run = the reference program run on the same (possibly edited) input.
4. `explain.ts`: turn a validator `Failure { code, seq, expected, actual }` into one plain sentence from templates, e.g. "Step 31: the array is no longer a permutation of the input. Your edit dropped a value." No LLM calls in this lane.
5. `checks.ts`: for learner code, run N=50 seeded random inputs through the validator and return `passes(N)` or the first failing input (shrunk to the smallest failing array if simple to do).
6. `labels.ts`: trust label for a run: `Reference` | `Passes checks (N inputs)` | `Fails: <reason> @ step k` | `Error: <message>` | `Stopped: step limit`.

Rules: never mutate a parent run. Every fork is a new immutable run with a parent pointer. Never import from src/render or src/app. Ambiguity => `docs/HANDOFF.md`. Never push.
