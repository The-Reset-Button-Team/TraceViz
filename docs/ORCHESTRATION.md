# Orchestration (Claude Code CLI, subagents, worktrees)

Branch: all work happens on `feat/fork-and-break`. Never commit to `main`/`master`. Never push; the user reviews and pushes.

## Lanes
| Agent | Owns | Worktree |
|---|---|---|
| vta-core | src/vta | yes |
| lang-author | src/lang | yes |
| fork-engineer | src/fork | yes |
| feedback-engineer | src/learn, src/narration | yes |
| pack-author | src/packs, src/library, src/draft | yes |
| primitives-builder | src/render | yes |
| stage-ui | src/app | yes |
| validator-tester | tests/** (not red-team) | yes |
| red-team | tests/red-team | yes |
| design-reviewer | read-only | no |
| research-librarian | docs/research | no |

## Phases and gates
| Phase | Who | Gate |
|---|---|---|
| 0 | main session (plan mode) | branch created; REPO_STATE.md; additive scaffold; `src/vta/types.ts` from spec; scripts; typecheck passes |
| 1 | vta-core, lang-author, pack-author, validator-tester, primitives-builder, feedback-engineer, research-librarian (parallel) | merged in that order (vta-core, lang-author, pack-author, validator-tester, primitives-builder, feedback-engineer); tests green |
| 2 | fork-engineer (needs lang + vta merged) | fork tests green |
| 3 | stage-ui (Welcome page, Workbench, narration bar, call-stack strip) | Welcome -> Workbench works for arrays, linked list, stack/queue, graph; narration on every step |
| 4 | red-team + design-reviewer (parallel) | zero escapes; design list clear |
| 5 | owners fix; rerun 4; write REVIEW.md | both gates green |

## Merge rules
Agent branches merge into `feat/fork-and-break` with `git merge --no-ff`, one at a time in the order above, running `npm run test` and `npm run typecheck` after each. A conflict touching a file that existed before this build => stop and ask the user.

## Handoffs
`docs/HANDOFF.md`: agents append `[from -> to] request`. Orchestrator resolves between phases.

## REVIEW.md (final deliverable for manual review)
List: what was built per phase, every pre-existing file touched (should be near zero), test/typecheck results, red-team and design-reviewer outputs, open handoffs, known limitations, and the exact commands to review (`git log --oneline main..HEAD`, `git diff --stat main..HEAD`).
