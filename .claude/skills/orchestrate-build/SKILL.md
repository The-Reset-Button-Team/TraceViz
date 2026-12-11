---
name: orchestrate-build
description: Run the full TraceViz build on branch feat/fork-and-break with parallel subagents in worktrees and gates between phases. Use when asked to build or continue.
---
# Orchestrate build

Read `docs/ORCHESTRATION.md`. You are the orchestrator (main session); do not do lane work yourself.

**Phase 0 (plan mode first):** confirm clean git state, create branch `feat/fork-and-break` from the current branch (never commit to main/master). Audit the repo and write `docs/REPO_STATE.md` (stack, scripts, existing files, what must not be overwritten). Scaffold additively; create `src/vta/types.ts` and `src/packs/types.ts` from `docs/vta-spec.md`; add npm scripts `test`, `typecheck`, `lint`, `shoot`. Ask the user before changing any pre-existing file. Gate: typecheck passes.

**Phase 1 (parallel, worktrees):** vta-core, lang-author, pack-author, validator-tester, primitives-builder, feedback-engineer, research-librarian. Merge order: vta-core, lang-author, pack-author, validator-tester, primitives-builder, feedback-engineer. Gate: tests green.

**Phase 2:** fork-engineer. Gate: fork tests green.

**Phase 3:** stage-ui (Welcome page, Workbench, narration bar, call-stack strip). Gate: Welcome -> Workbench works for arrays, linked list, stack/queue, graph; narration on every step.

**Phase 4 (parallel):** red-team + design-reviewer. Gate: zero escapes, design list clear.

**Phase 5:** owners fix; rerun Phase 4; write `REVIEW.md` per ORCHESTRATION.md.

Rules: resolve `docs/HANDOFF.md` between phases; no agent edits outside its lane; never push; stop and ask if a merge conflict touches a pre-existing file.
