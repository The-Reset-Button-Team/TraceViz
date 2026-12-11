# Novelty and gaps

## Novelty claims (to be tested, not assumed)
| # | Claim | Closest prior | Difference | Proof needed |
|---|---|---|---|---|
| N1 | Execution as a **forkable tree**, each branch judged by independent oracles | Python Tutor (#24, single linear trace); time-travel debuggers; live-programming systems; ALGOGEN (#26, trace/render decoupling with an aggregate benchmark) | Fork by data edit or by overriding one decision; two-lane divergence view; oracle-based verdict per branch. ALGOGEN verifies generated traces but does not let a learner fork or edit a run and reports benchmark success, not a per-run verdict | Prior-art search (time-travel debugging, live programming); user study |
| N2 | **Break the Code**: learner edits algorithm text; failure localized and explained at the first divergent step | Mutation testing tools; Whyline (#22) | Aimed at learners; compares against a reference lane; template explanations from oracle failures | Mutant-detection rate; learning study |
| N3 | Trust labels that never overstate ("Passes checks on N inputs") | SGA (#4), PAL (#8) verify layouts or answers; ALGOGEN (#26) reports aggregate success | Honest per-run evidence label surfaced to the learner, not a benchmark-level success rate | Usability study on label comprehension |
| N4 | Interpreter + independent-oracle split as a reusable pattern | Faithful CoT (#9); ALGOGEN (#26) emits tool-generated traces but does not judge learner code | Oracles decide correctness of arbitrary learner code | Fuzz and mutation results |
| N5 | **Topic Packs**: subjects as data with a per-class independent oracle, so new topics (and later AI-drafted programs) are judged without trusting the author | #8, #9 (execute then check), #4 (spatial only), #26 (single AV benchmark) | Oracle-class verification extends to learner-edited and AI-drafted code | Oracle acceptance/rejection tests; cross-pack fuzz |
| N6 | **Step-forkable, content-addressed Manim cinema** synchronized to an oracle-checked trace, with honest divergence and prefix reuse | #1/#2 (Manim generation), #4 (layout verification), #26 (trace/render decoupling), #24 (linear trace), #22 (trace questions) | Learner changes the world mid-video; only the segment containing the edit and its suffix render; cache keys are state+events, not run ids; the video marks the divergence and carries the per-run trust label | Partial-render latency/cache-hit metrics; video-step fidelity; study with the four Cinema arms |
| N7 | **Complex systems topics are data packs, not bespoke visualisers** | #26 (single AV benchmark); course-specific OS/DBMS visualisers | Scheduling, page replacement and B+ tree use the same interpreter, fork tree, trust labels and Cinema path as arrays; the subject supplies one oracle and one scene adapter | Cross-pack contract tests; oracle acceptance/rejection; renderer parity between SVG and video |
| N8 | **Forkable concurrent transaction schedules** with an independent serializability oracle and a synchronized Manim cinema | Transaction/isolation demos; database visualisers; #24 linear traces | The learner edits or forks the interleaving, the oracle rebuilds a conflict graph and final values, and the same schedule feeds the SVG stage and the video; a lost update is a first-class, labelled trace rather than a slide | Conflict-graph oracle tests; fork/edit mutants; comparison against serial reference; study |
Caution: none of these is established until prior-art search and evaluation are done.

Update 2026-12-01: ALGOGEN (#26) was verified and added as the closest prior art for trace/render
decoupling. N1, N3, N4, and N5 are therefore narrower than in the first draft; ALGOGEN reports
aggregate task success and does not support learner-driven forks or per-run trust labels.

## Gaps addressed
| Gap | Evidence | Fix |
|---|---|---|
| G1 Generated animations have layout and semantic errors | #1, #4, #10, #11, #26 | Deterministic interpreter + oracles; no LLM in the loop |
| G2 Watching does not give lasting learning | #6, #13, #15 | Learner changes the run (fork, edit) |
| G3 "Interactive" is rarely theorized or evaluated | #17, #7, #14 | Map features to engagement level; evaluate with learner-state analysis |
| G4 LLM help can harm learning | #25 | No LLM answers in MVP; deterministic, templated feedback |
| G5 Claims without evidence | evidence-notes.md | Report observed results only |
| G7 One-subject tools; adding a topic means new custom code | #24 (programs only), #1-#3 (per-request generation), #26 (single AV benchmark) | Pack interface: data + one oracle |
| G8 OS/DBMS animation is usually course-specific and hand-built | OS/DBMS visualisers in teaching tools; #26's single AV benchmark | Scheduling, paging and B+ tree as packs with one oracle and shared render primitives; adding a subject does not add an engine |
| G9 Concurrency is taught as a static slide or a simulator with no forked evidence | transaction/isolation demos; textbook schedules | Editable/forkable interleavings, conflict-graph oracle, final-value oracle and a shared SVG/Manim presentation |
| G6 No honest signal of how much a run was checked | #4 (spatial only), #26 (aggregate success only) | Per-run trust label |

## Evaluation plan (proposal)
Three arms: static explanation, passive animation, workbench (fork + edit). Pre-test, post-test,
delayed retention. Report sample size, exclusions, effect sizes with confidence intervals,
limitations. Also report: mutant detection rate, interpreter fuzz agreement, escapes found by
red-team.
