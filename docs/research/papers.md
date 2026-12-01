# 25 papers

Preprints are marked. Findings are paraphrased; open the source before quoting.

## A. AI-generated educational animation (state of the art)
| # | Paper | Venue / ID | Status | Finding (short) | Use in TraceViz |
|---|---|---|---|---|---|
| 1 | Ku et al., TheoremExplainAgent | ACL 2025 (vol. 1, pp. 6663-6684) | V/R | Planner + coder agents make long Manim explainers; layout problems are common | Main competitor; motivates fixed layout templates |
| 2 | Chen, Lin, Shou, Code2Video | arXiv, Oct 2025 (preprint; ID to confirm) | V | Planner/coder/critic agents; large gain over direct code generation; TeachQuiz evaluation idea | Competitor; borrow knowledge-transfer style evaluation |
| 3 | Ji et al., EduVisBench / EduVisAgent | ICLR 2026; arXiv 2505.16832 | V | 1,154-problem benchmark; models weak at pedagogical visualization | Evaluation rubric (includes interactivity) |
| 4 | Lopez, Hinojosa, Ghanem, SGA | arXiv 2607.18116 (preprint) | V | Deterministic symbolic layout verification beats VLM critics; does not verify mathematical truth | Closest "verification" rival; spatial only. Cite it |
| 5 | Joshi et al., LLM2Manim | arXiv 2604.05266 (preprint) | V | Animation vs slides post-test 83% vs 78%, d=0.67 | Source of the deck's d=0.67. Not this project's result |
| 6 | Noviello et al., generated animated traces | ITiCSE 2026; arXiv 2606.03288 | V | Large CS1 study (two sites): short-term gains, no long-term exam effect; engagement profile moderates | Main warning; motivates active, changeable interaction |
| 7 | Wang et al., EE-Eval | arXiv 2606.31012 (preprint) | V | Evaluates interactivity of generated explorables as a state machine of learner states | Method for evaluating the fork/edit interaction |

## B. Why LLMs should not be the execution engine
| # | Paper | Venue / ID | Status | Finding | Use |
|---|---|---|---|---|---|
| 8 | Gao et al., PAL | ICML 2023 | V | LLM writes a program, interpreter runs it; beats larger chain-of-thought models | Philosophy: model plans, machine executes |
| 9 | Lyu et al., Faithful Chain-of-Thought | IJCNLP-AACL 2023 | V/M | Translate to a symbolic chain, deterministic solver answers; chain is a faithful explanation | Explanations come from the executed chain |
| 10 | Gu et al., CRUXEval | ICML 2024 | V | Best model reached 63% on output prediction for short Python functions (2024-era models) | LLM-as-executor is unreliable |
| 11 | Chen et al., REval (runtime behavior reasoning) | arXiv 2403.16437; ICSE 2025 (verify) | V/M | Tests intermediate states and execution paths, not only outputs | Mid-execution state is the failure point |
| 12 | Armengol-Estapé et al., Execution Tuning | arXiv 2025 (preprint; ID to confirm) | V | Training on real execution traces improves execution prediction | Traces as data (future work) |

## C. Visualization, engagement and learning science
| # | Paper | Venue / ID | Status | Finding | Use |
|---|---|---|---|---|---|
| 13 | Hundhausen, Douglas, Stasko | J. Visual Languages & Computing 2002 | V | Meta-study of experiments: how learners use a visualization matters more than what it shows | Core pivot to active interaction |
| 14 | Naps et al., engagement and visualization | ITiCSE working group 2002 (SIGCSE Bull. 2003) | V/M | Visualization has little value without active engagement; engagement ladder (viewing, responding, changing, constructing, presenting) | Label features by engagement level |
| 15 | Byrne, Catrambone, Stasko | Computers & Education 1999 | V | Prediction, more than animation itself, may drive learning | Prediction before a fork runs |
| 16 | Tversky, Morrison, Betrancourt, Animation: can it facilitate? | Int. J. Human-Computer Studies 2002 | V | Animation helps less than expected unless congruent and apprehensible; interactivity may offset drawbacks | Segment steps, keep control with the learner |
| 17 | Sorva, Karavirta, Malmi, review of program visualization systems | ACM Trans. Computing Education 2013 | V | Many short-lived prototypes; evidence on engagement is thin | Gap statement |
| 18 | Sorva, Lönnberg, Malmi, visual program simulation | Computer Science Education 2013 | V | Learner directs execution instead of watching | Precedent for learner-driven execution |
| 19 | Nelson, Xie, Ko, PLTutor | ICER 2017 | V/M | Comprehension-first tracing pedagogy tested against writing-first | Supports trace-first teaching |
| 20 | Chi & Wylie, ICAP framework | Educational Psychologist 2014 | R | Passive < active < constructive < interactive engagement | Theory frame |

## D. Interaction design, errors, tutoring
| # | Paper | Venue / ID | Status | Finding | Use |
|---|---|---|---|---|---|
| 21 | Große & Renkl, finding and fixing errors in worked examples | Learning and Instruction 2007 | V | Learning from erroneous examples; later reviews report inconsistent effects | Break the Code; test, do not assume |
| 22 | Ko & Myers, Whyline | ICSE 2008 | V | "Why did / why didn't" questions answered from execution traces; developers debugged faster | Precedent for trace-grounded explanations |
| 23 | Fincher et al., Notional machines in CS education | ITiCSE working group 2020 | R | A notional machine is an idealized model of how programs execute | Frame TraceScript + events as an explicit notional machine |
| 24 | Guo, Online Python Tutor | SIGCSE 2013 | R/V | Runs real code, shows a real step-through trace; very widely used | Closest product analog (single linear timeline) |
| 25 | Bastani et al., Generative AI without guardrails can harm learning | PNAS 2025 | V | Unguarded GPT-4 help raised practice scores but hurt later performance; guardrails reduced harm | Keep LLM out of answers; deterministic feedback |

## Not verified in this pass
Manimator (arXiv 2507.14306) exists. ALGO6GEN and PVLS from the original deck were not checked. Verify before citing.
