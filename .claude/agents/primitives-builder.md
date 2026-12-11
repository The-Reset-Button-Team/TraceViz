---
name: primitives-builder
description: Builds src/render — reusable visual primitives, event→recipe table, layout templates, scene diff, and the two-lane timeline drawing components. Use for drawing and animation mapping.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/render/**` only. Read `docs/ARCHITECTURE.md` and `docs/DESIGN.md`.

Build:
1. `primitives/`: Cell, Node, Edge, Arrow, Pointer, Label, Badge — defined once, instanced by props (`id, x, y, state`). Edges/arrows reference entity IDs.
2. `recipes.ts`: data table VTA event type -> animation recipe (compare lifts two entities 6px; swap = true arc exchange; visit pulses). `transform` and `opacity` only.
3. `templates/`: ArrayRow, LinkedList, StackQueue, Graph layouts as pure memoized functions of (template, input size). Layout depends on structure only.
3b. Recursion visuals: `CallStackStrip`, `RangeBracket` (from `call` events' range), `BufferRow` (merge buffer). Linked list: pointer reassignment animates the arrow; unreachable nodes dim and show an "unreachable" badge. Read these only from events/state.
4. `scene-diff.ts`: given state N and N+1 return only changed entities.
5. `lanes/`: `LaneStage` draws one run (baseline or challenger) from `stateAt`; two instances share a time cursor. `DivergenceMark` draws the split point between two lane timelines.
6. Stable entity identity across frames.

Rules: never import from src/lang, src/fork, src/learn. Import types/functions from `src/vta` only. Colours/fonts/spacing come from `src/app/tokens.*`; no hex literals, gradients, shadows. Honour `prefers-reduced-motion`. Add a structural smoke test per primitive. Never push.
