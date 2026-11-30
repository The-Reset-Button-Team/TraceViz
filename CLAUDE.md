# Verified Algorithm Practice Lab — Claude context

**AI explains. Trace proves. Learner does.**

Invariant: **nothing reaches the learner unless deterministic code replay-verified it.** The LLM may
only paraphrase trace predicates and hints, and its output is validated before display.

The contract is `packages/core/src/schema.ts` (versioned zod Trace/Event, v1.0). If code and contract
disagree, the contract wins — or the contract is wrong and must be changed first, deliberately.
`docs/vta-spec.md` and `docs/claude-setup.md` describe the archived Python prototype; they are history,
not the current contract.

---

## Stack and layout

| Path | Contents |
|---|---|
| `packages/core/src/` | Pure TS, no DOM/Node: schema, hash, reducer, validator, corrupt, grader, hints, tutor-filter, metrics |
| `packages/algos/src/` | One module per algorithm: generator + invariants; `registry.ts` |
| `apps/web/src/` | React + Vite, SVG renderer, Zustand, Tailwind; Watch / Predict / Bug-Hunt |
| `apps/api/src/` | Fastify, Drizzle/Postgres, zod (M4+) |
| `e2e/` | Playwright + axe (M7) |
| `archive/python-vta/` | Archived Python/VTA prototype; do not add features there |

Algorithms: bubble, selection, insertion, merge, quick, binary search, BFS, DFS, stack/queue.

---

## Commands

```bash
corepack pnpm test                         # full Vitest suite (~11s)
corepack pnpm typecheck                    # tsc --noEmit, no `any`
corepack pnpm vitest run packages/algos/test/property.test.ts
corepack pnpm vitest run -t "bubble_sort"  # one test name
corepack pnpm dev:web                      # Vite dev server
corepack pnpm build:web                    # production build
```

`pnpm` may only be available through corepack in this environment. Do not use npm/yarn.

---

## Core rules

1. **Reducer is immutable.** `applyEvent` returns a new state and never mutates its input. Replay is
   `S0 -> S1 -> ... -> Sn`; `seq` is contiguous from 0.
2. **Every event asserts pre-state.** `compare` carries `left`/`right`; `swap` carries
   `before`/`after`; `write` carries `oldValue`; `set_var` carries `before`. This is what makes
   corruption detectable.
3. **The validator gates rendering.** `validateTrace` runs schema -> Pydantic-equivalent zod ->
   replay -> finalState -> invariants. If it fails, render nothing; show the error.
4. **Hash + invariants badge.** `hashTrace` hashes the canonical trace; the badge shows the hash and
   invariant results. Presentation never enters the trace.
5. **Grader is exact.** `eventSignature` compares type + payload; no fuzzy or LLM grading.
6. **Hints are templates.** `renderPredicate` is the answer. The LLM may rephrase only; `filterTutorReply`
   rejects contradictions and early answer leaks, falling back to the template.
7. **Trace fidelity is 100% by construction.** UI frames come from `replayStates`, never from a
   parallel algorithm implementation.

## Algorithm rule

Adding an algorithm = **one file under `packages/algos/src/` + one registry entry**. It must provide:

- `generate(input: unknown): Trace` — deterministic, contiguous events, `line` pointing at pseudocode;
- `invariants: InvariantCheck[]` — domain truth from the input, not a copy of the generator;
- `pseudocode` lines and `examples`.

No algorithm logic in the UI. No new event type without updating the core schema, reducer, validator,
and tests together.

---

## Tests and definition of done

- Property tests per algorithm: random, duplicates, sorted, reversed, empty, single, max size.
- Every seeded corruption kind (1,000 seeds) must be rejected for every algorithm.
- Grader exact on every event; reducer immutable; `traceFidelity === 100`.
- Tutor filter blocks adversarial contradictions and leaks; template fallback.
- Done = `corepack pnpm test` and `corepack pnpm typecheck` green. Report failures with output.

## Current state

M1–M7 are complete: core + algorithms, Watch / Predict / Bug-Hunt / Simulate, Why/Why-not, the
Fastify + Postgres API (auth, classes, reports, tutor), study mode, CI/benchmark, Docker, and a
class-based dark mode. [`docs/m4-m7-plan.md`](docs/m4-m7-plan.md) keeps the ownership and ordered
task split. Ready-to-paste role prompts:
[`docs/team-onboarding-prompts.md`](docs/team-onboarding-prompts.md).

## Stop and report

Stop when the trace schema cannot express an algorithm, when an invariant is ambiguous, or when a
change would break a consumer. Do not invent semantics to make tests pass. Do not add features beyond
the current milestone.
