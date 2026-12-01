---
name: pack-author
description: Builds Topic Packs (src/packs), the fuzzy topic library for the welcome page (src/library) and the draftProgram stub (src/draft). Use for adding subjects or programs.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/packs/**`, `src/library/**`, `src/draft/**`. Contract: `docs/vta-spec.md` sections 10-12 (Topic Packs, narration notes, library, draft).

Build, using existing repo code where it is good (the app already animates merge sort and other array algorithms: adopt them, do not discard them without listing in REPO_STATE.md):
1. `src/packs/types.ts` per the spec (if the orchestrator has not created it) and `registry.ts`.
2. Packs: `arrays` (bubble, insertion, merge, quick if present, binary search), `linked_list` (insert, delete, reverse, find middle), `stack_queue`, `graph` (BFS; DFS if cheap). Each pack: `initState`, `builtins` (read-only compute), `reducers`, `oracle.ts`, `programs/` as readable TraceScript with per-line `notes` using `{placeholders}` (no literal digits), `inputSchema` + `generateInput(seed)`.
3. Oracles are obviously-correct plain code and MUST NOT import `src/lang`. Linked-list oracle: replay the intended operation on a plain array model; check traversal from head matches; no cycles; no lost nodes.
4. `src/library/search.ts`: offline fuzzy search over title, aliases, tags (for example "reverse a linked list", "ll reverse", "mergesort") returning `program | pack | none`. Unit-test typos and aliases.
5. `src/draft/draftProgram.ts`: stub returning `{ status: 'unavailable' }` plus a documented request/response schema for the future proxy. No network code.
6. Packs for trees, OS scheduling, page replacement, B-tree are NOT built; register them as `soon` entries (title + tags only) so the welcome page can show them disabled.

Rules: never import from `src/render` or `src/app`. Never put trust labels in program data. Spec ambiguity => `docs/HANDOFF.md`. Never push.
