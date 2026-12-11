# TraceViz (TVIA) — project context

**Product:** a workbench where the learner changes an algorithm's world and sees exactly where reality splits.
Two signature features: **Fork Reality** (branch a run at any step by changing a value or flipping a decision) and **Break the Code** (edit a line of the algorithm and see where and why it fails).
Everything is a run in a tree; every run is judged by independent oracles. UI: simple, calm, industry-standard polish.

MVP subjects (Topic Packs): arrays (sorting/searching incl. merge sort), linked list, stack/queue, graph (BFS). Trees, OS and DBMS are shown as "soon" until each has its own oracle. First screen is a Claude-style welcome page (type or pick a topic).

## Read first (in this order)
1. `docs/ARCHITECTURE.md`  2. `docs/vta-spec.md`  3. `docs/DESIGN.md`  4. `docs/ORCHESTRATION.md`  5. `docs/research/README.md`

## Prime directives (never violate)
1. **Repo safety.** This repo may already contain code. Inspect before editing. Record findings in `docs/REPO_STATE.md`.
   Never delete or overwrite an existing file you did not create without listing it there first and asking the user.
   Prefer additive changes. Never run `git push`, `git reset --hard`, `git clean -f*`, `git checkout -- .`, or force anything. Never read `.env*`.
2. **Trust boundary.** The interpreter (`src/lang`) runs programs; independent oracles and the validator (`src/vta`) judge them. Oracles share no code with the interpreter.
   Renderer, UI and any LLM are downstream consumers. A failed validation is never "fixed" by editing the trace.
3. **Renderer purity.** `src/render` never computes algorithm state and never imports from `src/lang`, `src/fork` or `src/learn`. It consumes runs and `stateAt` from `src/vta` only.
3b. **Learner code is data.** No `eval`, `new Function`, dynamic import, or host access. Own parser/interpreter, hard step/event limits, nothing rendered as HTML.
4. **Define once, instance many.** Visual primitives (Cell, Node, Edge, Arrow, Pointer, Label, Badge) are defined once in `src/render/primitives`.
   Every entity has a stable ID used as the React key. Arrows and edges attach to entity IDs, never to coordinates.
5. **Data-driven animation.** Event type → recipe lives in one table (`src/render/recipes.ts`). Animate `transform` and `opacity` only.
   Adding an algorithm on an existing structure = a new simulator only. No new drawing code.
6. **Design bar.** Follow `docs/DESIGN.md`: flat, hairline borders, semantic tokens only (accent for your branch, danger for failures, success for passes). No gradients, shadows, glass, emoji, stock art, three-card grids. Colours come from `src/app/tokens.*` only. Hooks enforce part of this; `design-reviewer` checks the rest.
7. **Evidence honesty.** No unsourced numbers in code, UI or docs. Learning claims need a citation from `docs/research/papers.md` or must be labelled "target, not result".
7b. **Topic Packs.** A new subject = a new pack (data + one oracle). Oracles live in `src/packs/*/oracle.ts` and must not import `src/lang`. Verification is per oracle class, not per algorithm. Narration notes may contain no literal digits.
8. **LLM is optional.** App must work offline with the LLM disabled. LLM only phrases text derived from the trace; it never supplies state, answers or code.
9. **Trust labels.** Every run shows one truthful label: `Reference`, `Passes checks (N inputs)`, `Fails: <reason> @ step k`, `Error`, `Stopped: step limit`. Never upgrade a label. "Passes checks" is evidence, not proof.
10. **Branch discipline.** Work only on branch `feat/fork-and-break`. Never commit to main/master. Never push.

## Stack
If the repo already has a stack, keep it. Default for new scaffolding: Vite + React + TypeScript, Vitest, fast-check, Playwright (dev only), SVG rendering, Radix UI, CodeMirror 6, Lucide.
Run everything in the browser; no backend for the MVP.

## Layout
```
src/vta/        types, canonical JSON, reducer, validator, oracles, diff     (vta-core)
src/lang/       TraceScript lexer, parser, interpreter, builtins, programs   (lang-author)
src/fork/       run tree, checkpoints, forks, explanations, checks, labels   (fork-engineer)
src/learn/      prediction prompt, attempt log, summary                      (feedback-engineer)
src/narration/  one-line step explanations from the trace                    (feedback-engineer)
src/packs/      topic packs: structure, builtins, reducers, oracle, programs (pack-author)
src/library/    fuzzy topic search for the welcome page                      (pack-author)
src/draft/      draftProgram stub + proxy contract (no LLM calls in MVP)     (pack-author)
src/render/     primitives/, recipes.ts, templates/, lanes/, scene-diff      (primitives-builder)
src/app/        Workbench, tokens, motion, onboarding                        (stage-ui)
tests/          unit + property + fuzz + mutation tests from the spec        (validator-tester)
tests/red-team/ attacks                                                      (red-team)
docs/research/  papers, novelty, gaps, evidence notes                        (research-librarian)
```

## Commands (create these npm scripts if missing)
`npm run dev` · `npm run test` · `npm run typecheck` · `npm run lint` · `npm run shoot` (screenshots to `.artifacts/screens/`)

## Definition of done
Tests pass, typecheck clean, red-team finds zero escapes, design-reviewer passes, `docs/REPO_STATE.md` is current, no TODO left without an owner.

## Working rules for all agents
- Stay in your lane (directories above). If you need a change elsewhere, write it in `docs/HANDOFF.md` and stop.
- If the spec is ambiguous, write the question in `docs/HANDOFF.md` and use the most conservative reading. Do not invent behaviour.
- Commit to your own branch with small, clear messages. Never push.
