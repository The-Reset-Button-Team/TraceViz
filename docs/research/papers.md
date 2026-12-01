# 26 papers

Preprints are marked. Findings are paraphrased; open the source before quoting.

Verification pass 2026-12-01: every table entry's identifier and venue was checked against arXiv,
Crossref DOI metadata, OpenReview, ACL Anthology, or PMLR. Status **V** means identifier and venue
were checked in that pass; it does not mean the full paper was read end to end. Preprints are
labelled as such. See "Verification notes" at the end for what is still open.

## A. AI-generated educational animation (state of the art)
| # | Paper | Venue / ID | Status | Finding (short) | Use in TraceViz |
|---|---|---|---|---|---|
| 1 | Ku et al., TheoremExplainAgent | ACL 2025 vol. 1, pp. 6663-6684; arXiv 2502.19400; DOI 10.18653/v1/2025.acl-long.332 | V | Planner + coder agents make long Manim explainers; layout problems are common | Main competitor; motivates fixed layout templates |
| 2 | Chen, Lin, Shou, Code2Video | arXiv 2510.01174 (preprint; no venue listed) | V | Planner/coder/critic agents; large gain over direct code generation; TeachQuiz evaluation idea | Competitor; borrow knowledge-transfer style evaluation |
| 3 | Ji et al., EduVisBench / EduVisAgent | ICLR 2026 Poster; arXiv 2505.16832 | V | 1,154-problem benchmark; models weak at pedagogical visualization | Evaluation rubric (includes interactivity) |
| 4 | Lopez, Hinojosa, Ghanem, SGA | Findings of EMNLP 2026; arXiv 2607.18116; DOI 10.18653/2026.findings-emnlp.454 | V | Deterministic symbolic layout verification beats VLM critics; does not verify mathematical truth | Closest "verification" rival; spatial only. Cite it |
| 5 | Joshi et al., LLM2Manim | arXiv 2604.05266 (preprint); DOI 10.48550/arXiv.2604.05266 | V | Within-subject study (100 undergraduates): animation vs slides post-test 83% vs 78%; learning-gain d=0.67, engagement d=0.94, cognitive load d=0.41 | Source of the deck's d=0.67 (and of d=0.94/d=0.41). Not this project's results |
| 6 | Noviello et al., AI-generated traces for novice programmers | ITiCSE 2026; arXiv 2606.03288; DOI 10.1145/3803400.3809346 | V | Large CS1 study (two sites): short-term gains, no long-term exam effect; engagement profile moderates | Main warning; motivates active, changeable interaction |
| 7 | Wang et al., EE-Eval | AIED 2026 (LNCS); arXiv 2606.31012; DOI 10.1007/978-3-032-29755-6_9 | V | Evaluates interactivity of generated explorables as a finite-state machine of learner-controllable states and transitions | Method for evaluating the fork/edit interaction |
| 26 | Liao et al., ALGOGEN | arXiv 2605.12159 (preprint; no venue listed) | V | LLM-generated Python tracker emits VTA-JSON traces; deterministic renderer; 99.8% vs 82.5% task success on 200 LeetCode tasks | Closest prior art for trace/render decoupling; source of the deck's 99.8% |

## B. Why LLMs should not be the execution engine
| # | Paper | Venue / ID | Status | Finding | Use |
|---|---|---|---|---|---|
| 8 | Gao et al., PAL | ICML 2023 (PMLR 202), pp. 10764-10799; arXiv 2211.10435 | V | LLM writes a program, interpreter runs it; beats larger chain-of-thought models | Philosophy: model plans, machine executes |
| 9 | Lyu et al., Faithful Chain-of-Thought | IJCNLP-AACL 2023; DOI 10.18653/v1/2023.ijcnlp-main.20; arXiv 2301.13379 | V | Translate to a symbolic chain, deterministic solver answers; chain is a faithful explanation | Explanations come from the executed chain |
| 10 | Gu et al., CRUXEval | ICML 2024 (PMLR 235), pp. 12931-12950; arXiv 2401.03065 | V | GPT-4 pass@1 without CoT: 67% input, 63% output prediction on short Python functions; with CoT the best output score is 81.9% (2024-era models) | LLM-as-executor is unreliable; CoT helps but does not solve it |
| 11 | Chen et al., REval (runtime behavior reasoning) | ICSE 2025; arXiv 2403.16437 | V | Tests intermediate states and execution paths, not only outputs | Mid-execution state is the failure point |
| 12 | Armengol-Estapé et al., Execution Tuning | arXiv 2503.05703 (preprint; no venue listed) | V | Training on real execution traces improves execution prediction | Traces as data (future work) |

## C. Visualization, engagement and learning science
| # | Paper | Venue / ID | Status | Finding | Use |
|---|---|---|---|---|---|
| 13 | Hundhausen, Douglas, Stasko | J. Visual Languages & Computing 13(3):259-290 (2002); DOI 10.1006/jvlc.2002.0237 | V | Meta-study of experiments: how learners use a visualization matters more than what it shows | Core pivot to active interaction |
| 14 | Naps et al., engagement and visualization | ITiCSE working group 2002; also SIGCSE Bull. 2002 (print 2003); DOI 10.1145/960568.782998 | V | Visualization has little value without active engagement; engagement ladder (viewing, responding, changing, constructing, presenting) | Label features by engagement level |
| 15 | Byrne, Catrambone, Stasko | Computers & Education 33(4):253-278 (1999); DOI 10.1016/S0360-1315(99)00023-8 | V | Prediction, more than animation itself, may drive learning | Prediction before a fork runs |
| 16 | Tversky, Morrison, Betrancourt, Animation: can it facilitate? | Int. J. Human-Computer Studies 57(4):247-262 (2002); DOI 10.1006/ijhc.2002.1017 | V | Animation helps less than expected unless congruent and apprehensible; interactivity may offset drawbacks | Segment steps, keep control with the learner |
| 17 | Sorva, Karavirta, Malmi, review of program visualization systems | ACM Trans. Computing Education 13(4):1-64 (2013); DOI 10.1145/2490822 | V | Many short-lived prototypes; evidence on engagement is thin | Gap statement |
| 18 | Sorva, Lönnberg, Malmi, visual program simulation | Computer Science Education 23(3):207-238 (2013); DOI 10.1080/08993408.2013.807962 | V | Learner directs execution instead of watching | Precedent for learner-driven execution |
| 19 | Nelson, Xie, Ko, "Comprehension First" (PLTutor) | ICER 2017; DOI 10.1145/3105726.3106178 | V | Comprehension-first tracing pedagogy tested against writing-first | Supports trace-first teaching |
| 20 | Chi & Wylie, ICAP framework | Educational Psychologist 49(4):219-243 (2014); DOI 10.1080/00461520.2014.965823 | V | Passive < active < constructive < interactive engagement | Theory frame |

## D. Interaction design, errors, tutoring
| # | Paper | Venue / ID | Status | Finding | Use |
|---|---|---|---|---|---|
| 21 | Große & Renkl, finding and fixing errors in worked examples | Learning and Instruction 17(6):612-634 (2007); DOI 10.1016/j.learninstruc.2007.09.008 | V | Learning from erroneous examples; later reviews report inconsistent effects | Break the Code; test, do not assume |
| 22 | Ko & Myers, Whyline ("Debugging reinvented") | ICSE 2008, pp. 301-310; DOI 10.1145/1368088.1368130 | V | "Why did / why didn't" questions answered from execution traces; developers debugged faster | Precedent for trace-grounded explanations |
| 23 | Fincher et al., Notional machines in CS education | ITiCSE working group 2020; DOI 10.1145/3437800.3439202 | V | A notional machine is an idealized model of how programs execute | Frame TraceScript + events as an explicit notional machine |
| 24 | Guo, Online Python Tutor | SIGCSE 2013; DOI 10.1145/2445196.2445368 | V | Runs real code, shows a real step-through trace; very widely used | Closest product analog (single linear timeline) |
| 25 | Bastani et al., Generative AI without guardrails can harm learning | PNAS 122(26), 2025; DOI 10.1073/pnas.2422633122 | V | Unguarded GPT-4 help raised practice scores but hurt later performance; guardrails reduced harm | Keep LLM out of answers; deterministic feedback |

## Verification notes (2026-12-01)

- **All 25 original entries resolved.** No entry remains marked `M`, and no "to confirm"/"verify"
  marker remains. Venues for #9, #11, #14, and #19 are now confirmed; the former `V/M` and `R`
  statuses are now `V`.
- **Preprints still marked:** #2 (Code2Video), #5 (LLM2Manim), #12 (Execution Tuning), and #26
  (ALGOGEN). No peer-reviewed venue is listed for these on arXiv or Crossref as of the check date.
- **#4 and #7 are no longer preprints.** SGA was published at Findings of EMNLP 2026; EE-Eval was
  published at AIED 2026 (LNCS, online 2026, print volume dated 2027).
- **ALGO6GEN does not resolve.** No arXiv or Crossref record matches that spelling. The likely
  intended paper is ALGOGEN (#26), arXiv 2605.12159, now tabled. Its abstract is the source of the
  deck's 99.8% figure (a task success rate, not a correctness measure).
- **PVLS remains unresolved.** A candidate is "Development and evaluation of a dynamic code
  visualization system for C programming education: The PVLS approach", Social Sciences & Humanities
  Open (2025), DOI 10.1016/j.ssaho.2025.101962, but it cannot be confirmed as the deck's reference.
  Do not cite it as such without checking the deck's original citation.
- **Manimator** (arXiv 2507.14306, 2025) was verified as a real preprint but is not tabled because no
  claim here uses it.
- **SJR quartiles were not checked.** No venue tier is claimed.
