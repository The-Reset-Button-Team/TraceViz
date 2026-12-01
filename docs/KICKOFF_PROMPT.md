You are the orchestrator for the TraceViz rebuild. Work in this repo on branch `feat/fork-and-break` only. I will review everything manually before anything is merged.

## Read first
`CLAUDE.md`, then `docs/ARCHITECTURE.md`, `docs/vta-spec.md`, `docs/DESIGN.md`, `docs/ORCHESTRATION.md`, `docs/research/README.md` (and `evidence-notes.md`). They are the contract. Do not contradict them; if something is ambiguous, write it in `docs/HANDOFF.md` and take the stricter reading.

## Why we are rebuilding
The first version came out generic and bland: not interactive enough, no wow factor, no explanation per step, and only arrays. The new product:
1. **Welcome page** (Claude-style): the learner types what they want to learn or picks a topic; the app opens the matching program in the Workbench, or says honestly that it is not available yet.
2. **Workbench** with **one-line narration** synced to every step, pseudocode with the active line, and recursion visuals (call stack, range brackets, merge buffer).
3. **Fork Reality**: pause at any step, change a value or flip one decision, and a second timeline branches off and diverges live next to the original.
4. **Break the Code**: edit a line of the algorithm (TraceScript), run it, see exactly where and why it fails versus the reference run.
5. **Topic Packs**: subjects are data (structure, builtins, reducers, one independent oracle, programs). MVP packs: arrays (incl. merge sort), linked list, stack/queue, graph. Trees, OS and DBMS appear as disabled "soon" chips; never fake them.
Everything is a run in a tree; independent oracles judge every run; trust labels never overstate.

## Hard rules
- Branch: stay on `feat/fork-and-break`. Never commit to main/master. Never push. Never force anything. Never read `.env*`.
- Repo safety: this repo already contains code (including working array visualizations such as merge sort). Before changing anything, audit it and write `docs/REPO_STATE.md`. Reuse what is good (adopt existing algorithms into the arrays pack). Do not delete files. Old UI that conflicts with `docs/DESIGN.md` is moved with `git mv` into `src/legacy/`, not deleted, and listed in REPO_STATE.md. Ask me before touching any other pre-existing file.
- Learner code is data: own parser and interpreter, no `eval`/`new Function`, hard step/event/call-depth limits.
- No LLM calls and no network in this build. `draftProgram` is a stub with a documented contract only. Must work offline.
- Narration numbers come only from the trace; notes may not contain literal digits.
- No unsourced numbers anywhere. Learning claims only with a citation from `docs/research/papers.md`, otherwise labelled "target, not result".
- Stay in lanes. Each subagent edits only its own directories.

## UI/UX bar (non-negotiable)
Simple yet captivating, professional industry standard: Linear / Vercel / Figma level polish. Welcome page and Workbench only. Flat surfaces, hairline borders, semantic tokens only, Inter + JetBrains Mono, Radix UI primitives, CodeMirror 6, Lucide icons. Motion only where it carries meaning; the split animation is the showpiece. The Workbench opens already running an example, never blank. A new user reaches a visible fork within 60 seconds without reading anything. No large empty canvas (merge sort shows brackets, buffer row and call stack). Both themes designed. Keyboard complete, AA contrast, reduced-motion honoured. Details are in `docs/DESIGN.md`.

## Process
Use plan mode for Phase 0. Present your Phase 0 plan and wait for my approval before making changes. After that, run phases with the project subagents, invoking them by name, in parallel where the plan allows (each in its own worktree):

- **Phase 0 (you):** confirm clean git state and branch; audit repo; write `docs/REPO_STATE.md`; scaffold additively; create `src/vta/types.ts` and `src/packs/types.ts` from the spec; add npm scripts `test`, `typecheck`, `lint`, `shoot` (Playwright screenshots to `.artifacts/screens/`). Gate: typecheck passes.
- **Phase 1 (parallel):** `vta-core`, `lang-author`, `pack-author`, `validator-tester`, `primitives-builder`, `feedback-engineer`, `research-librarian` (verify the paper list; fix anything marked M or "to confirm"). Merge in that order, run tests after each merge. Gate: tests green.
- **Phase 2:** `fork-engineer`. Gate: fork tests green.
- **Phase 3:** `stage-ui` builds the Welcome page, Workbench, narration bar and call-stack strip. Gate: Welcome -> Workbench works for arrays, linked list, stack/queue and graph, with narration on every step.
- **Phase 4 (parallel):** `red-team` and `design-reviewer`. Gate: zero escapes and a clear design list.
- **Phase 5:** owners fix findings; rerun Phase 4; write `REVIEW.md`.

Between phases: resolve `docs/HANDOFF.md`, commit with clear messages, and print a short status (what was merged, test results, open items). If a merge conflict touches a pre-existing file, stop and ask me.

## Definition of done
Tests pass, typecheck clean, red-team escapes = 0 (or listed honestly), design-reviewer list clear, `docs/REPO_STATE.md` and `REVIEW.md` complete. `REVIEW.md` must include: what was built per phase, every pre-existing file touched or moved, test and typecheck results, red-team and design-reviewer outputs, known limitations, and the exact review commands (`git log --oneline main..HEAD`, `git diff --stat main..HEAD`).

Begin with Phase 0 in plan mode.
