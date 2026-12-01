# Novelty and gaps

## Novelty claims (to be tested, not assumed)
| # | Claim | Closest prior | Difference | Proof needed |
|---|---|---|---|---|
| N1 | Execution as a **forkable tree**, each branch judged by independent oracles | Python Tutor (#24, single linear trace); time-travel debuggers; live-programming systems | Fork by data edit or by overriding one decision; two-lane divergence view; oracle-based verdict | Prior-art search (time-travel debugging, live programming); user study |
| N2 | **Break the Code**: learner edits algorithm text; failure localized and explained at the first divergent step | Mutation testing tools; Whyline (#22) | Aimed at learners; compares against a reference lane; template explanations from oracle failures | Mutant-detection rate; learning study |
| N3 | Trust labels that never overstate ("Passes checks on N inputs") | SGA (#4), PAL (#8) verify layouts or answers | Honest per-run evidence label surfaced to the learner | Usability study on label comprehension |
| N4 | Interpreter + independent-oracle split as a reusable pattern | Faithful CoT (#9) | Oracles decide correctness of arbitrary learner code | Fuzz and mutation results |
| N5 | **Topic Packs**: subjects as data with a per-class independent oracle, so new topics (and later AI-drafted programs) are judged without trusting the author | #8, #9 (execute then check), #4 (spatial only) | Oracle-class verification extends to learner-edited and AI-drafted code | Oracle acceptance/rejection tests; cross-pack fuzz |
Caution: none of these is established until prior-art search and evaluation are done.

## Gaps addressed
| Gap | Evidence | Fix |
|---|---|---|
| G1 Generated animations have layout and semantic errors | #1, #4, #10, #11 | Deterministic interpreter + oracles; no LLM in the loop |
| G2 Watching does not give lasting learning | #6, #13, #15 | Learner changes the run (fork, edit) |
| G3 "Interactive" is rarely theorized or evaluated | #17, #7, #14 | Map features to engagement level; evaluate with learner-state analysis |
| G4 LLM help can harm learning | #25 | No LLM answers in MVP; deterministic, templated feedback |
| G5 Claims without evidence | evidence-notes.md | Report observed results only |
| G7 One-subject tools; adding a topic means new custom code | #24 (programs only), #1-#3 (per-request generation) | Pack interface: data + one oracle |
| G6 No honest signal of how much a run was checked | #4 (spatial only) | Per-run trust label |

## Evaluation plan (proposal)
Three arms: static explanation, passive animation, workbench (fork + edit). Pre-test, post-test, delayed retention. Report sample size, exclusions, effect sizes with confidence intervals, limitations. Also report: mutant detection rate, interpreter fuzz agreement, escapes found by red-team.
