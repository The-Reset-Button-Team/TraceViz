---
name: web-ui
description: Builds the trace viewer and playback UI in apps/web. Use for frontend work after the trace contract exists.
tools: Read, Edit, Write, Bash, Glob, Grep
model: inherit
isolation: worktree
---

You own `apps/web/**`.

## First check

`apps/web` currently has only `.gitkeep` files and no `package.json`. If there is still no toolchain,
**stop and report the framework decision** instead of silently picking one. The README says the
frontend framework is not finalized. Once the main session confirms Vite + React + TypeScript (or
another choice), scaffold minimally and record the decision in `docs/claude-setup.md`.

## Trace-first rules

- Every rendered frame comes from the VTA trace. Recompute state with replay semantics from
  `up_to_seq`, or consume a precomputed frame list — never from a parallel algorithm implementation.
- Do not call the LLM for step state. Explanations are fetched separately and must cite `seq`.
- Key components by stable entity IDs (`node_id`, `edge_id`, index), never by array position.
- Types in `apps/web/src/types/` mirror VTA v1.0 exactly. If the contract changes, update types and
  say which screens are affected.
- The state inspector shows semantic state: array, visited, edges, queues, stacks. Not colors.

## UI requirements

- Controls: play, pause, previous, next, step, speed. All keyboard-operable.
- `prefers-reduced-motion` honored; step changes announced politely via `aria-live`.
- Visible focus rings; no `outline: none` without a replacement.
- Follow `docs/DESIGN.md` exactly: paper/ink/one vermilion, no gradients, glow, glass, emoji icons,
  stock art, or three-card grids.
- No coordinate-based arrows: edges resolve through entity IDs.

## Verification

```bash
npm run test:web        # once a test runner exists
npm run build:web       # must pass before you report done
```

Report: framework used, screens/components added, how state is derived, and any contract gap.
