"""Build the JETIA-format TraceViz manuscript (DOCX).

Run: python scripts/make_manuscript.py
Output: docs/manuscript/TraceViz_IEEE_Sections_Manuscript.docx
"""
from __future__ import annotations

from pathlib import Path
import json
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "manuscript"
FIG = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
INK = RGBColor(0x0F, 0x14, 0x19)
MUTED = RGBColor(0x5B, 0x65, 0x73)

doc = Document()
section = doc.sections[0]
section.page_width = Inches(8.5)
section.page_height = Inches(11)
section.left_margin = Inches(0.625)
section.right_margin = Inches(0.625)
section.top_margin = Inches(0.75)
section.bottom_margin = Inches(0.75)

normal = doc.styles["Normal"]
normal.font.name = "Times New Roman"
normal.font.size = Pt(10)
normal.font.color.rgb = INK
normal.paragraph_format.space_after = Pt(4)
normal.paragraph_format.space_before = Pt(0)
normal.paragraph_format.line_spacing = 1.0


def run_style(run, size=10, bold=False, italic=False, color=INK):
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.color.rgb = color


def para(text="", size=10, bold=False, italic=False, align=WD_ALIGN_PARAGRAPH.JUSTIFY,
         after=4, color=INK, indent=False):
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.0
    if indent:
        p.paragraph_format.first_line_indent = Inches(0.2)
    if text:
        run_style(p.add_run(text), size, bold, italic, color)
    return p


def title(text):
    p = para(text, 10, False, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
    p.paragraph_format.keep_with_next = True


def subtitle(text):
    p = para(text, 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=3)
    p.paragraph_format.keep_with_next = True


def bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.line_spacing = 1.0
    run_style(p.add_run(text), 10)


def code(lines):
    for line in lines:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.left_indent = Inches(0.12)
        run_style(p.add_run(line), 8.0)


def caption(text):
    p = para(text, 8, False, True, WD_ALIGN_PARAGRAPH.CENTER, 2, MUTED)
    p.paragraph_format.keep_with_next = True


def source(text="Source: Authors, (2026)."):
    para(text, 8, False, False, WD_ALIGN_PARAGRAPH.CENTER, 8, MUTED)


def figure(path, cap, width=3.35):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(str(path), width=Inches(min(width, 3.35)))
    caption(cap)


def table(headers, rows, widths=None, size=8.0, cap=None):
    size = 8.0
    if cap:
        caption(cap)
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    trPr = t.rows[0]._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    tblHeader.set(qn("w:val"), "true")
    trPr.append(tblHeader)
    for i, h in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.text = ""
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run_style(p.add_run(h), size, False)
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            run_style(p.add_run(str(val)), size)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Inches(w * 0.52)
    para("", after=2)


def reference(text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.line_spacing = 1.0
    p.paragraph_format.left_indent = Inches(0.22)
    p.paragraph_format.first_line_indent = Inches(-0.22)
    run_style(p.add_run(text), 10)


def page_number(p):
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    p.add_run()._r.addnext(fld)


# ---------------------------------------------------------------- front matter
para("TraceViz: Forkable, Oracle-Verified Execution Traces with Content-Addressed Manim Cinema for Systems Education",
     10, False, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para("Dr. Vijayendra Gaikwad, Prasoon Amol Bodke, Atharv Deepak Bodkhe, Pranav Girish Chaudhari, Daksh Nitin Chaukhande",
     10, False, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
para("Department of Computer Engineering, Vishwakarma Institute of Technology (VIT), Pune, Maharashtra, India",
     10, False, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
para("Corresponding author: Dr. Vijayendra Gaikwad.",
     10, False, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)
title("Abstract")
para("Process-based topics such as B+ tree insertion, CPU scheduling, page replacement and transaction isolation are "
     "difficult because correctness depends on intermediate states, not only the final answer. Existing visualisers replay "
     "a fixed trace, generated animations can be semantically wrong, and concurrency is usually a static schedule. We present "
     "TraceViz, a browser-first workbench that treats the execution trace as the unit of interaction and evidence. A "
     "deterministic TraceScript interpreter emits typed events; independent Topic Pack oracles validate each run; a fork "
     "engine branches by changing a value, a decision or the code; and one replayed state feeds an authoritative SVG stage "
     "and a content-addressed Manim film. We ship eight Topic Packs and 25 programs, including OS scheduling, page "
     "replacement, B+ tree and concurrency. On 1,250 reference runs, completion, replay validity and oracle acceptance are "
     "100%; the validator suite rejects corrupted traces and the red-team and mutation suites pass. The distinctive "
     "contribution is a forkable transaction schedule judged by a serializability oracle and co-rendered as SVG and video. "
     "Learner effects and a formal prior-art claim remain future work.",
     10, False, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=8)
title("Keywords")
para("verified visualization, execution traces, algorithm education, topic packs, Manim, concurrency.",
     10, False, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=10)

ieee_section = doc.add_section(WD_SECTION.CONTINUOUS)
ieee_section.page_width = Inches(8.5)
ieee_section.page_height = Inches(11)
ieee_section.left_margin = Inches(0.625)
ieee_section.right_margin = Inches(0.625)
ieee_section.top_margin = Inches(0.75)
ieee_section.bottom_margin = Inches(0.75)
cols = ieee_section._sectPr.xpath("./w:cols")[0]
cols.set(qn("w:num"), "2")
cols.set(qn("w:space"), "520")

# ---------------------------------------------------------------- I
title("Introduction")
para("Process-based topics in computer science are hard to learn because the answer is a sequence of states. A student may "
     "memorise that a B+ tree splits when a node overflows, yet still be unable to say which key moved upward, at which step "
     "the tree stopped being a search tree, or why two transactions produced a lost update. Textbooks and slides show the "
     "before and after, but not the exact transition that connects them. Program visualisers help, yet most of them replay a "
     "single fixed trace: the learner can watch, but cannot change the world and ask what would have happened.", indent=True)
para("The problem has three parts. First, a visualisation is only as trustworthy as the execution that produced it. Large "
     "language models can generate attractive Manim code, but they can also generate a semantically wrong animation; the "
     "result looks polished while the split, the schedule or the trace is wrong. Second, passive watching does not reliably "
     "produce durable learning. Third, most tools are specialised: arrays, graphs and linked lists are common, while B+ trees, "
     "CPU scheduling, page replacement and transaction isolation usually require separate, hand-built demonstrators.")
para("This paper asks a different question: what if the learner could change the run itself, while the evidence for the "
     "result stayed independent of the code that produced it? TraceViz answers with five design decisions. (i) A small, "
     "deterministic TraceScript interpreter emits typed events; learner code is data and is never evaluated as host code. "
     "(ii) Independent Topic Pack oracles judge the result; the interpreter never grades itself. (iii) A run tree lets the "
     "learner fork a value, a decision or the code, with a visible divergence and a truthful label. (iv) The same replayed "
     "state drives an authoritative SVG workbench and an optional Manim film, with content-addressed segments so a fork "
     "reuses the prefix. (v) Complex systems are data packs, not new engines: OS scheduling, page replacement, B+ tree and "
     "concurrency share the same trace, fork and rendering path as arrays and graphs.")
para("The contributions are: (C1) a trace-first contract with an interpreter/oracle trust boundary and per-run trust labels; "
     "(C2) eight Topic Packs and 25 programs, including four systems topics; (C3) a fork engine with data, decision and code "
     "branches, checkpoints and prefix reuse; (C4) a content-addressed Cinema pipeline that presents the trace in Manim while "
     "keeping SVG authoritative; and (C5) a forkable concurrency schedule with an independent conflict-graph and final-value "
     "oracle. The remainder describes the architecture, the reference evaluation and the limits of the present evidence.")

# ---------------------------------------------------------------- II
title("Literature Review")
subtitle("II.1 Execution traces as notional machines")
para("A notional machine is an explicit model of how a program executes [23]. TraceViz makes that model concrete as a "
     "sequence of typed events. TraceScript is deliberately small: integers, booleans, null, opaque node references, "
     "functions, recursion, arrays, conditionals and bounded loops. The interpreter exposes a resumable state boundary, so a "
     "run can be paused, serialised and resumed without re-executing the learner's program in the browser.", indent=True)
subtitle("II.2 Replay, independent oracles and trust labels")
para("The validator replays every event from the initial state and compares the replayed final state with the declared final "
     "state. It then applies the pack's oracle. The oracle shares no code with the interpreter and judges the result: a "
     "sorting oracle checks sorted order plus permutation; a B+ tree oracle checks ordering, separators, leaf depth, occupancy "
     "and the leaf key set; a scheduling oracle re-simulates the policy and compares the Gantt chart; a paging oracle "
     "re-simulates evictions; and a concurrency oracle rebuilds the conflict graph and final values. The UI reports exactly "
     "one label: Reference, Passes checks (N inputs), Fails: reason @ step k, Error, or Stopped: step limit. A label is never "
     "upgraded [3, 4, 26].", indent=True)
subtitle("II.3 Visualization, engagement and generation")
para("Hundhausen et al. found that how learners use a visualisation matters more than what it shows [13]; Naps et al. "
     "described an engagement ladder from viewing to constructing [14]; and Byrne et al. found that prediction, more than "
     "animation alone, can drive learning [15]. Tversky et al. caution that animation helps only when it is congruent and "
     "apprehensible [16]. These findings motivate two choices in TraceViz: the learner changes the run instead of only watching "
     "it, and the visual steps are semantic rather than decorative. The related-generation literature is equally relevant. "
     "TheoremExplainAgent and Code2Video generate long Manim explainers [1, 2]; LLM2Manim reports learning gains from "
     "LLM-generated Manim [5]; EduVisBench measures pedagogical visualisation quality [3]; and ALGOGEN decouples an "
     "LLM-generated trace from a deterministic renderer [26]. TraceViz differs by making the trace forkable, by judging every "
     "branch with an independent pack oracle, and by keeping the video downstream of the authoritative SVG.", indent=True)

subtitle("II.3.1 What the closest systems verify")
para("The comparison in Table 4 is deliberately narrow. Python Tutor executes real Python and is the closest product analogue, "
     "but it exposes a single timeline and has no oracle verdict [24]. Whyline answers why/why-not questions from an execution "
     "trace and is the closest interaction analogue, but it does not fork a run [22]. ALGOGEN decouples an LLM-generated "
     "trace from a deterministic renderer and reports aggregate task success, not a per-run verdict [26]. LLM2Manim and "
     "TheoremExplainAgent improve the quality of generated Manim, but the correctness of the execution remains an assumption "
     "[1, 2, 5]. SGA verifies diagram layout, not mathematical or algorithmic truth [4]. EduVisBench and EE-Eval measure "
     "pedagogical visualisation and interactivity, but they do not provide a per-run proof object [3, 7]. The closest learning "
     "warning is the large CS1 study of AI-generated traces, which found short-term gains but no long-term exam effect [6]. "
     "Together these results suggest that a trace-first, forkable, independently judged artifact is a useful complement rather "
     "than a replacement for generated explanation.", indent=True)
para("Two older lines of work remain relevant. Program visualisation reviews report many short-lived prototypes and thin "
     "evidence on engagement [17]; visual program simulation showed that learners benefit when they direct execution [18]; "
     "and comprehension-first tracing argues for reading traces before writing programs [19]. The ICAP framework predicts that "
     "constructive and interactive activity should outperform passive viewing [20], which is the theoretical reason for "
     "making the run forkable rather than only animated. The prediction literature adds a practical constraint: the learner "
     "should commit to an expectation before the branch is revealed [15], which is why the fork popover asks a one-line "
     "question before it runs.", indent=True)

table(
    ["System", "What is verified", "Learner control", "Systems coverage"],
    [
        ["Python Tutor [24]", "execution only", "step/back", "arrays, objects"],
        ["Whyline [22]", "trace questions", "why/why-not", "general programs"],
        ["ALGOGEN [26]", "aggregate task success", "view", "AV tasks"],
        ["LLM2Manim [5]", "none", "watch", "mathematics"],
        ["TheoremExplainAgent [1]", "layout/visual quality", "watch", "mathematics"],
        ["SGA [4]", "layout", "watch", "generated diagrams"],
        ["EduVisBench [3]", "pedagogical rubric", "view", "mixed"],
        ["TraceViz", "replay + independent oracle per run", "fork value/decision/code", "arrays to DBMS/OS"],
    ],
    [1.45, 1.65, 1.2, 1.35], 7.6,
    "Table 1: What the closest systems verify and what the learner can change.",
)
source()

subtitle("II.3.2 What current evaluations leave out")
para("The literature is rich in generation quality and in engagement theory, but thin in per-run evidence. A paper may "
     "report that generated animations look better, or that a visualisation arm scored higher on a post-test, without "
     "exposing the intermediate state that made the result correct or incorrect. The closest exception is ALGOGEN, which "
     "verifies generated traces at scale but reports aggregate task success rather than a per-run label [26]. The large CS1 "
     "study of AI-generated traces is a useful warning: short-term gains did not survive to the exam [6]. These results "
     "motivate an artifact that can be audited after the session, not only watched during it.", indent=True)
para("A second omission is the learner's ability to change the object under study. Python Tutor and Whyline let the learner "
     "ask about a trace but not rewrite it [22, 24]; LLM2Manim and TheoremExplainAgent generate a new video but do not expose "
     "a branch point [1, 5]. The contribution of TraceViz is therefore complementary: it does not claim a better generator; it "
     "claims a better evidence object around which generation, prediction and debugging can be organised.", indent=True)

subtitle("II.4 Why a fixed event catalogue")
para("A fixed catalogue is a deliberate constraint. If every pack introduced new event types, the validator, the narration, "
     "the recipe table and the Python schema would all grow with the subject count, and a trace would stop being portable. "
     "The catalogue gives a small shared vocabulary; packs encode subject semantics in the payload and in their reducers. "
     "Pure query builtins are the escape hatch for control values that should not produce an event. The cost is that some "
     "events are reused across subjects, so narration and reducers must branch on the pack. The benefit is that the fork tree, "
     "the labels and the Cinema path do not change when a new subject is added.", indent=True)
para("The same reasoning applies to the scene templates. Four MVP templates are reused for arrays, lists, stacks/queues and "
     "graphs; three systems templates cover the scheduler, paging and tree/schedule families. A new algorithm on an existing "
     "structure adds no drawing code, and a new structure adds one template, not a new engine. This is the practical meaning "
     "of define-once, instance-many in the architecture.", indent=True)

subtitle("II.5 Research questions and measures")
para("The paper is organised around four questions. RQ1 asks whether a reference corpus can be replay-validated and "
     "oracle-accepted without a language model. RQ2 asks whether a fork is equivalent to a fresh run on the edited input and "
     "whether the first divergence is reported faithfully. RQ3 asks whether one scene and recipe plan can drive both the SVG "
     "stage and the Manim film without the video becoming a second implementation. RQ4 asks whether forking improves "
     "first-divergence diagnosis and delayed retention; RQ4 is planned, not measured here.", indent=True)
table(
    ["RQ", "Question", "Primary measure"],
    [
        ["RQ1", "Is the reference corpus valid?", "completion, replay, oracle acceptance"],
        ["RQ2", "Is a fork faithful?", "fork equivalence, divergence accuracy"],
        ["RQ3", "Does Cinema preserve the trace?", "state hash equality, pixel/step parity"],
        ["RQ4", "Does interaction improve learning?", "pre/post/delayed gain, diagnosis (planned)"],
    ],
    [0.55, 2.8, 2.0], 7.6,
    "Table 2: Research questions and primary measures.",
)
source()
para("The measures are deliberately separate. A single accuracy percentage would conflate replay correctness, oracle "
     "agreement, fork equivalence and learning. The paper reports each quantity with its unit and scope; the learner-effect "
     "measure is explicitly marked as future work.", indent=True)

subtitle("II.6 Why a trace is a better unit than a prompt")
para("A prompt asks a model to produce a result; a trace records the result as a sequence that can be replayed, compared and "
     "judged. The difference matters when the subject is process-based. A B+ tree split, a scheduling decision or a lost "
     "update is not a fact that can be checked from the final answer alone; the intermediate state is the object of study. "
     "Once the intermediate state is explicit, three operations become possible: replay it, fork it, and render it from the "
     "same data. These operations are the reason TraceViz uses a trace rather than an end-to-end prompt.", indent=True)
para("A trace also makes the failure local. If a learner removes a lock, the first divergent event is a concrete step, not a "
     "vague bad grade. If a generated animation is wrong, the state hash and the event sequence can show where it diverged "
     "from the replay. This locality is the practical advantage over a single aggregate success number, and it is the reason "
     "the same evidence can support a learner, an instructor and a reviewer.", indent=True)
para("The cost is that the trace must be produced by an engine small enough to trust. TraceScript is that engine. It is not "
     "a general-purpose language; it supports the constructs needed by the packs and nothing more. The constraint keeps the "
     "interpreter auditable and the event catalogue portable, at the price of writing reference programs in a small language "
     "rather than Python.", indent=True)

subtitle("II.7 Research gaps and the novelty claim")
para("The closest prior work leaves five gaps that matter for this paper. First, generated animations can be visually "
     "polished but semantically wrong, because the execution and the animation are coupled [1, 2, 5, 26]. Second, passive "
     "watching does not reliably produce durable learning; prediction and learner control matter more than animation alone "
     "[13-16]. Third, a visualiser rarely gives an honest, per-run signal of how much was checked [3, 4, 26]. Fourth, most "
     "tools are one-subject: adding B+ tree, scheduling or paging usually means another bespoke demonstrator [17, 24]. Fifth, "
     "concurrency is usually taught as a static schedule, with no forked evidence and no independent serializability verdict.", indent=True)
bullet("G1 — generated-animation errors: the interpreter and the oracle are independent, and the video is downstream of the trace.")
bullet("G2 — passive watching: the learner forks a value, a decision or the code, and the branch is compared with a reference.")
bullet("G6 — no honest evidence: every run carries one label that is never upgraded, and the label is backed by replay and an oracle.")
bullet("G7 — one-subject tools: eight Topic Packs share one interpreter, fork tree, renderer and Cinema path.")
bullet("G9 — static concurrency: the learner edits or forks a transaction schedule, and an independent oracle rebuilds the conflict graph and final values.")
para("The novelty claim is therefore not “animation”. It is a combination: a forkable execution run, an independent "
     "oracle verdict on every branch, and one replayed state that drives both an authoritative SVG stage and a content-addressed "
     "Manim film. The sharpest instance is the forkable transaction schedule with a serializability oracle. To our knowledge "
     "no prior system combines these four properties; this is a claim to validate with the prior-art matrix, not an "
     "established historical assertion.", indent=True)

subtitle("II.8 Design implications")
para("Four design implications follow from the literature. First, the execution engine and the presenter should be separated, "
     "because a generated animation is not evidence of execution. Second, the learner should be able to change the world, not "
     "only the viewport, so the trace must be resumable and branchable. Third, a per-run verdict should be visible without "
     "asking the learner to trust a log; this motivates one label and an evidence drawer. Fourth, a new subject should not "
     "require a new engine, otherwise the tool remains one-subject. These implications are the requirements behind the five "
     "design decisions in the Introduction and the pack contract in Section III.3.", indent=True)
para("A subtle implication concerns the role of the language model. In many systems the model writes both the algorithm and "
     "the animation, so an error can enter at either stage. TraceViz keeps the model optional and downstream: an LLM may draft "
     "TraceScript or phrase a sentence, but the interpreter, the oracle and the renderer remain deterministic. This is a "
     "defensive design: the system can be useful with no model at all.", indent=True)

para("A closer reading of the 26 sources shows four distinct contributions. The generation line (TheoremExplainAgent, "
     "Code2Video, LLM2Manim) demonstrates that a planner can produce long Manim explanations and that generated video can "
     "improve short-term learning, but correctness of the execution is outside its scope. The verification line (SGA, "
     "EduVisBench, EE-Eval) checks layout or pedagogical quality; it does not check the algorithm. The learning line "
     "(Hundhausen, Naps, Byrne, Tversky, Sorva, Nelson, Chi and Wylie) explains why interaction and prediction matter, but "
     "does not supply a forkable artifact. The debugging line (Whyline, Python Tutor, REval) grounds explanation in a trace; "
     "it still treats the trace as read-only. TraceViz sits at the intersection: a trace is produced deterministically, "
     "judged by an oracle, exposed for forking, and then presented in two coordinated views. The matrix below records the "
     "role of each source; it is not a claim that each source is superseded.", indent=True)
table(
    ["#", "Work / venue", "Use in this paper"],
    [
        ["1", "TheoremExplainAgent, ACL 2025", "generated long Manim; layout errors"],
        ["2", "Code2Video, arXiv 2025", "planner/coder/critic generation"],
        ["3", "EduVisBench, ICLR 2026", "pedagogical visualization rubric"],
        ["4", "SGA, Findings EMNLP 2026", "layout verification, not semantics"],
        ["5", "LLM2Manim, arXiv 2026", "Manim learning gains"],
        ["6", "Noviello et al., ITiCSE 2026", "short-term trace gains, no long-term effect"],
        ["7", "EE-Eval, AIED 2026", "interactivity evaluation"],
        ["8", "PAL, ICML 2023", "program-aided execution"],
        ["9", "Faithful CoT, IJCNLP 2023", "symbolic chain as explanation"],
        ["10", "CRUXEval, ICML 2024", "LLM execution limits"],
        ["11", "REval, ICSE 2025", "runtime behavior reasoning"],
        ["13", "Hundhausen et al., 2002", "use matters more than content"],
        ["14", "Naps et al., 2002", "engagement ladder"],
        ["15", "Byrne et al., 1999", "prediction drives learning"],
        ["16", "Tversky et al., 2002", "animation congruence"],
        ["17", "Sorva et al., 2013", "program visualization review"],
        ["18", "Sorva et al., 2013", "learner-directed simulation"],
        ["19", "Nelson et al., 2017", "comprehension-first tracing"],
        ["20", "Chi and Wylie, 2014", "ICAP engagement"],
        ["21", "Grosse and Renkl, 2007", "erroneous examples"],
        ["22", "Ko and Myers, 2008", "why/why-not trace questions"],
        ["23", "Fincher et al., 2020", "notional machines"],
        ["24", "Guo, 2013", "closest product analogue"],
        ["25", "Bastani et al., 2025", "unguarded AI help can harm"],
        ["26", "ALGOGEN, arXiv 2026", "trace/render decoupling"],
    ],
    [0.3, 2.2, 2.6], 7.2,
    "Table 3: Related-work matrix and the role of each source.",
)
source()

table(
    ["System", "Trace source", "Learner action", "Independent verdict", "Video", "Systems topics"],
    [
        ["Python Tutor [24]", "Real Python execution", "Step / back", "None", "No", "Mostly arrays/objects"],
        ["Whyline [22]", "Execution trace", "Why / why-not questions", "None", "No", "General programs"],
        ["ALGOGEN [26]", "LLM + Python tracker", "View", "Aggregate task success", "Deterministic renderer", "AV tasks"],
        ["LLM2Manim [5]", "LLM-generated Manim", "Watch", "None", "Manim", "Mathematics"],
        ["TraceViz", "Deterministic TraceScript interpreter", "Fork value/decision/code", "Per-run oracle label",
         "Content-addressed Manim + SVG", "Arrays, graphs, OS, paging, B+ tree, concurrency"],
    ],
    [1.05, 1.35, 1.2, 1.25, 1.05, 1.8], 7.5,
    "Table 4: Comparison with representative trace and animation systems.",
)
source()

# ---------------------------------------------------------------- III
subtitle("II.9 Synthesis: four gaps in the evidence chain")
para("The literature can be read as a chain: a generator produces a visual artifact, a learner watches it, and an evaluation "
     "measures a score. Each link is studied, but the chain is rarely exposed end to end. The first gap is execution: a "
     "generated animation may be beautiful and wrong. The second is evidence: a final score does not say which intermediate "
     "state failed. The third is interaction: a fixed trace cannot answer a what-if question. The fourth is coverage: a tool "
     "usually serves one subject, so a department needs several tools. TraceViz addresses the four gaps with one artifact: a "
     "deterministic trace, a per-run oracle label, a fork tree and a pack contract.", indent=True)
para("The synthesis also clarifies what is not claimed. The paper does not claim that deterministic traces are new, that "
     "Manim is new, or that a single study can establish learning. It claims that the combination makes a different object "
     "possible: a run that can be changed, judged and presented from the same state. The closest prior work supplies pieces "
     "of that object, but not the full chain.", indent=True)

subtitle("II.10 Detailed comparison with the closest systems")
para("Python Tutor is the closest product analogue because it executes real code and shows a step-by-step trace [24]. Its "
     "strength is breadth: any Python program can be inspected. Its limitation for this paper is the object of interaction: "
     "the trace is read-only, there is no pack oracle and no branch tree. TraceViz does not attempt to execute Python; it "
     "trades breadth for a small, deterministic language and a per-run evidence label. A course could use both, with Python "
     "Tutor for free-form programs and TraceViz for the concepts where the intermediate state must be judged.", indent=True)
para("Whyline answers why and why-not questions by querying a recorded execution [22]. It is closer to TraceViz in spirit "
     "because the explanation is grounded in the trace rather than in a generated narrative. The difference is the unit of "
     "interaction: Whyline asks a question about a fixed run, while TraceViz changes the run and compares the branches. The "
     "two could be combined: a future version could use the fork tree as the index for why/why-not queries.", indent=True)
para("ALGOGEN shows that a deterministic renderer can consume a generated trace at scale [26]. It is the closest prior art "
     "for the trace/render split and it reports a strong aggregate task-success number. TraceViz differs in two ways: the "
     "learner can edit the trace, and the verdict is per run rather than aggregate. The aggregate number is useful for a "
     "benchmark; the per-run label is useful for a learner and for an instructor.", indent=True)
para("LLM2Manim and TheoremExplainAgent show that a model can produce attractive Manim explanations and that generated video "
     "can improve short-term learning [1, 5]. They do not supply an independent execution oracle. A wrong split or a wrong "
     "schedule can therefore survive as a polished animation. TraceViz inverts the dependency: the trace is produced first, "
     "the oracle judges it, and the video is a presenter. The model is optional and never authoritative.", indent=True)
para("SGA and EduVisBench evaluate the visual artifact rather than the algorithm [3, 4]; EE-Eval evaluates interactivity as "
     "a finite-state machine of learner-controllable states [7]. These are useful instruments for a future study, but they "
     "do not answer whether the execution is correct. The closest learning warning is the large CS1 study of AI-generated "
     "traces, which found short-term gains but no long-term exam effect [6]. That result is the reason the paper reports "
     "corpus validity and labels the learning claim as planned rather than measured.", indent=True)
para("The synthesis is that prior work supplies a generator, a trace viewer, an interaction model or a learning theory, but "
     "not the full evidence chain. TraceViz's contribution is the chain itself: a deterministic run, an independent verdict, "
     "a forkable branch and a presentation that stays downstream. The novelty is therefore architectural and interactional, "
     "not a claim that no one has animated an algorithm before.", indent=True)

title("Methodology")
subtitle("III.1 Architecture and trust boundary")
para("TraceScript and an input produce typed VTA events. The validator replays the events and "
     "the pack oracle judges the run. The fork engine stores the run tree and creates data, decision and code branches. The "
     "renderer reads only Run and stateAt data; it never imports the interpreter, fork or learn modules. The Cinema builder "
     "turns the same replayed states and recipes into a data-only CinemaScript, which the optional Manim or Pillow service "
     "renders into segments. The SVG stage remains authoritative and offline; the video is a presenter.", indent=True)

subtitle("III.2 TraceScript and the VTA contract")
para("TraceScript is intentionally smaller than a general-purpose language. A grammar covers function definitions, return, "
     "let/assignment, indexed assignment, ascending and descending for, for-in over an array, while, if/else and expressions. "
     "Values are integers, booleans, null and opaque node references. The interpreter enforces step, event, call depth and size "
     "limits; learner code is never passed to eval/Function and nothing is rendered as HTML. The VTA event catalogue contains "
     "compare, swap, read, write, mark_sorted, set_range, probe, found, not_found, enqueue, dequeue, visit, discover, "
     "checkpoint, call, return, alloc, set_next, set_head, read_next, read_value, push and pop. Packs may add pure query "
     "builtins, but the catalogue stays fixed. This keeps the trace portable and the validator small.", indent=True)

table(
    ["Event", "Payload", "Meaning"],
    [
        ["compare", "i, j, left, right, result", "comparison of two values"],
        ["swap", "i, j, before, after", "exchange two positions"],
        ["read / write", "index, value / index, old, new", "low-level access"],
        ["mark_sorted", "index", "position finalized"],
        ["set_range", "low, high", "search window"],
        ["probe", "mid, value, target, result", "middle probe"],
        ["found / not_found", "index / {}", "search result"],
        ["enqueue / dequeue", "node / value", "queue operation"],
        ["visit", "node", "processed item"],
        ["discover", "from, to, result", "edge evidence"],
        ["checkpoint", "snapshot_id", "semantic boundary"],
        ["call / return", "fn, args, depth / fn, value, depth", "recursion"],
        ["alloc / set_next", "node, value / node, to", "linked structure"],
        ["set_head / read_next", "node / node, to", "list entry/read"],
        ["read_value", "node, value", "node read"],
        ["push / pop", "value or node", "stack operation"],
    ],
    [1.0, 2.25, 2.55], 7.6,
    "Table 5: VTA v1.2 event catalogue used by every pack.",
)
source()

subtitle("III.3 Topic Packs: subjects as data")
para("A Topic Pack supplies an input schema, a deterministic input generator, initial state, builtins, reducers, reference "
     "programs and one independent oracle. Adding an algorithm on an existing structure is a program plus line notes; adding "
     "a subject is a pack plus, when the structure is new, one scene template. Table 6 lists the shipped packs. The systems "
     "packs reuse existing event types with pack-specific reducers: scheduling uses enqueue/dequeue for the ready queue, write "
     "for a one-tick advance, visit for completion and found for a policy choice; paging uses read for an access, not_found "
     "for a fault, found for a victim and write for a load; B+ tree uses read for a node visit, compare for a key comparison, "
     "probe for a child descent and write for a leaf insert; concurrency uses checkpoint for begin/focus, read/write for "
     "shared variables, enqueue/dequeue for lock/unlock and visit for commit.", indent=True)
table(
    ["Pack", "Programs", "Oracle class", "Template"],
    [
        ["Arrays", "5", "sorting / searching", "ArrayRow"],
        ["Linked list", "4", "list model + reachability", "LinkedList"],
        ["Stack / queue", "2", "LIFO/FIFO model", "StackQueue"],
        ["Graph", "2", "BFS/DFS traversal", "Graph"],
        ["OS scheduling", "4", "policy simulation (FCFS/SJF/RR/Priority)", "Scheduler"],
        ["Page replacement", "3", "FIFO/LRU/Optimal simulation", "Paging"],
        ["B+ tree", "2", "ordered index invariants", "BTree"],
        ["Concurrency", "3", "conflict graph + serializability", "Transactions"],
    ],
    [1.2, .8, 3.25, 1.15], 8,
    "Table 6: Shipped Topic Packs and oracle classes.",
)
source()

table(
    ["Pack", "State fields (core)", "Oracle checks"],
    [
        ["Arrays", "array, target, low, high, mid, found, sorted", "sorted + permutation; truthful search"],
        ["Linked list", "nodes, head", "path from head, reachability, no lost nodes"],
        ["Stack / queue", "stack, queue", "LIFO/FIFO order equals model"],
        ["Graph", "nodes, edges, queue, stack, visited", "traversal rules; reference distances"],
        ["Scheduling", "time, quantum, processes, ready, current, gantt", "policy re-simulation; Gantt; finish time"],
        ["Paging", "frames, references, cursor, hits, faults, history", "policy re-simulation; frames; evictions"],
        ["B+ tree", "root, nodes, visited, activeKey, foundKey, lastSplit", "separators, depth, occupancy, key set, path"],
        ["Concurrency", "variables, active, transactions, locks, schedule, conflicts", "conflict graph, serializability, locks, final values"],
    ],
    [1.05, 2.55, 2.2], 7.6,
    "Table 7: Pack state and oracle surfaces.",
)
source()

table(
    ["Pack", "Primary events", "Pure queries"],
    [
        ["Arrays", "compare, swap, read, write, mark_sorted, set_range, probe, found, not_found", "n, target"],
        ["Linked list", "alloc, set_next, set_head, read_next, read_value", "head"],
        ["Stack / queue", "push, pop, enqueue, dequeue", "count"],
        ["Graph", "enqueue, dequeue, visit, discover", "neighbors"],
        ["Scheduling", "enqueue, dequeue, write, visit, found", "count, ready_count, current_pid, remaining, quantum_left"],
        ["Paging", "read, not_found, found, write", "ref_count, page_at"],
        ["B+ tree", "read, compare, probe, write, found, not_found", "root, key_count, key_at, is_leaf, child_at"],
        ["Concurrency", "checkpoint, read, write, enqueue, dequeue, visit", "var_value"],
    ],
    [1.0, 2.6, 1.5], 7.2,
    "Table 8: Pack-to-event map; pure queries emit no event.",
)
source()

subtitle("III.4 Forking a run")
para("A run tree stores every branch with its program, input, overrides and parent link. A data fork changes one value; a "
     "decision fork overrides the result of one builtin call; a code fork re-runs an edited program from step zero. Arrays "
     "keep checkpoint prefix reuse: the child keeps the parent prefix to the nearest checkpoint, encodes the edit as a write "
     "event and replays the suffix. Non-array packs use a pack-specific data-edit adapter and create a fresh branch on the "
     "edited input, which keeps the pack state replay-valid. The first divergence is the first event whose type or payload "
     "differs; a code fork may produce no shared prefix, while a data fork reuses the checkpoint prefix. The UI shows the "
     "divergence on the timeline and keeps the pre-edit run as the comparison lane.", indent=True)

para("The fork engine is intentionally conservative. A data fork changes one input value and, for arrays, reuses the "
     "prefix to the nearest checkpoint; non-array packs use their adapter and replay the edited input as a fresh branch. A "
     "decision fork overrides the result of one builtin call, so only events at or after that call can change. A code fork "
     "restarts at step zero with the edited source. The first divergence is the first event whose type or payload differs; "
     "the timeline marks it and the inspector exposes the parent, the edit and the label. The label algebra is monotone: a "
     "branch can move from Reference to Fails, never the other way.", indent=True)
para("The fork tree is bounded to four live branches, with the root as the trunk. Pruning prefers leaves and never removes a "
     "pinned run; the only way to exceed the cap is to pin every other live branch, which is recorded in the handoff notes. "
     "This is a deliberate product constraint, not a hidden data loss: the inspector lists every live run and the parent link "
     "of each branch.", indent=True)

subtitle("III.5 Cinema: a presenter downstream of the trace")
para("The Cinema builder emits one frame per semantic step with the scene, event, recipe, narration, changed entity ids and "
     "state hash. Segments contain up to ten events or five seconds. The cache key is a canonical hash of schema, renderer, "
     "template, theme, layout, recipes, fps, canvas size, state-before, narration and events; run id and parent are excluded so "
     "equal prefixes are shared. A fork therefore regenerates only the segment containing the edit and its suffix. The Manim "
     "backend groups the plan by semantic step and plays Transform, FadeIn and Circumscribe animations; Pillow is the "
     "deterministic fallback. The browser uses one semantic clock for the SVG and both videos, with 0.5-2x speed and an "
     "independent motion scale for transitions. If the service is absent, the stage falls back to SVG only.", indent=True)
para("The cache key is, in compact form: K = H(schema, renderer, template, theme, layout, recipes, fps, width, height, "
     "state_before, narration, events[start:end]). The practical effect is that a fork reuses the prefix, and a narration "
     "edit invalidates the segment it changes.", indent=True)

subtitle("III.6 Interface and interaction")
para("The landing page is a minimal topic index rather than a marketing hero: a search field, one sentence of scope, and a "
     "two-column catalogue of packs and programs. The workbench has three stage views. Diagram shows the authoritative SVG at "
     "full width; Cinema shows the videos large; Split shows both. Present hides the editor and inspector and enlarges the "
     "active view. A step panel states what happened, why it matters and what comes next. Speed controls the clock; Motion "
     "controls transition duration. The change-a-value popover is populated by the pack's data-edit adapter and labels values "
     "such as a process burst, a page reference, a B+ tree key or an initial transaction variable.", indent=True)

subtitle("III.7 Experimental setup and definitions")
para("The reference corpus was measured with npm run metrics using 50 deterministic generated inputs per program: 1,250 runs "
     "over 8 packs and 25 programs. Completion is the fraction of runs ending completed; replay validity is the fraction "
     "whose events replay to the declared final state; oracle acceptance is the fraction accepted by the pack oracle. The "
     "test suite contributes 981 TypeScript tests (unit, property, fuzz, mutation, red-team) and 58 Python renderer tests. "
     "The legacy validator corruption suite used 1,000 seeds per corruption kind over the nine original algorithms. Timings "
     "are local, single-run measurements, not a controlled benchmark. Accuracy is reported as separate quantities rather "
     "than one number: replay accuracy, oracle accuracy, fork equivalence, divergence accuracy and label precision.", indent=True)

# ---------------------------------------------------------------- IV
subtitle("III.8 Reproducibility and package layout")
para("The implementation is deliberately small in its trust-critical parts. src/lang contains the lexer, parser and resumable "
     "interpreter; src/vta contains the trace types, canonical JSON, reducer, validator and oracles; src/fork contains the "
     "run tree, checkpoints, data/decision/code forks and label algebra; src/render contains the primitives, recipes, "
     "templates and lanes; src/cinema contains the script builder, segment planner, keys and client; src/app contains the "
     "Workbench and Calm Glass chrome; src/packs contains the eight Topic Packs. The optional renderer is a Python FastAPI "
     "service with Pillow and Manim backends. There is no backend requirement for the SVG workbench and no network call at "
     "runtime.", indent=True)
para("The evidence is reproducible from the repository. npm run metrics writes metrics-results.json with 50 seeds per program; "
     "npm run test runs the TypeScript suites; python -m pytest -q renderer/tests runs the renderer suites; npm run shoot "
     "captures the screenshots; scripts/make_manuscript.py rebuilds this document. The metrics script reports completion, "
     "replay and oracle acceptance separately, and the manuscript reports the same numbers rather than a composite score.", indent=True)
para("A limitation of the present package is that all reported evidence comes from the reference corpus and the authors' "
     "test suites, not from an independent replication. The corpus is reproducible from the repository; the manuscript "
     "README records the commands and the exact metrics file. The implementation and the evidence do not depend on the venue.", indent=True)

subtitle("III.9 Implementation and instrumentation")
para("The browser application is a Vite/React/TypeScript app. The trust-critical engine has no DOM dependency: src/lang, "
     "src/vta, src/fork and src/render are pure modules. The optional renderer is a Python FastAPI service; Pillow and Manim "
     "consume the same FramePlan. The UI uses CodeMirror 6, Radix primitives and Lucide icons. Tests are colocated with the "
     "engine and pack tests; the Python service has schema, cache, timing and render tests. The metrics script imports the "
     "same packs and validator as the app, so its numbers are not a second implementation.", indent=True)
table(
    ["Module", "Responsibility", "Evidence"],
    [
        ["src/lang", "lexer, parser, resumable interpreter", "parser/interpreter/recursion tests"],
        ["src/vta", "types, canonical JSON, reducer, validator, oracles", "unit, property, replay, corruption"],
        ["src/fork", "run tree, checkpoints, data/decision/code forks, labels", "fork suite, red-team"],
        ["src/render", "primitives, recipes, templates, scene adapter, lanes", "primitive/template/scene tests"],
        ["src/cinema", "script, segments, keys, clock, client, telemetry", "key/segment/timing tests"],
        ["src/packs", "eight packs, one oracle each, programs", "pack contract, oracle, mutation"],
        ["renderer", "Pillow/Manim, cache, encode, export", "58 pytest tests"],
    ],
    [1.0, 2.55, 1.8], 7.4,
    "Table 9: Module responsibility and test evidence.",
)
source()

subtitle("III.10 Reference programs")
para("The reference programs are part of the pack, not hidden test fixtures. The listings below show the exact source that "
     "is shipped and edited in the workbench. They use the same event vocabulary as the catalogue: compare/swap for arrays, "
     "enqueue/dequeue/visit/discover for graphs, write/visit/found for scheduling, read/not_found/found/write for paging, "
     "read/compare/probe/write for the B+ tree, and checkpoint/read/write/enqueue/dequeue/visit for concurrency.", indent=True)
para("Bubble sort", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for end from n-1 down to 1 do", "  for i from 0 to end-1 do", "    if compare(i, i+1) > 0 then", "      swap(i, i+1)", "    end", "  end", "end"])
para("Merge sort", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["def merge(lo, mid, hi)", "  let i = lo", "  let j = mid + 1", "  while i <= mid and j <= hi do", "    if compare(i, j) <= 0 then", "      i = i + 1", "    else", "      let k = j", "      while k > i do", "        swap(k-1, k)", "        k = k - 1", "      end", "      i = i + 1", "      mid = mid + 1", "      j = j + 1", "    end", "  end", "end", "def mergeSort(lo, hi)", "  if lo < hi then", "    let mid = (lo + hi) / 2", "    mergeSort(lo, mid)", "    mergeSort(mid+1, hi)", "    merge(lo, mid, hi)", "  end", "end", "mergeSort(0, n-1)"])
para("Linked-list reversal", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["let prev = null", "let cur = head()", "while cur != null do", "  let nxt = next(cur)", "  setNext(cur, prev)", "  prev = cur", "  cur = nxt", "end", "setHead(prev)"])
para("BFS", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["enqueue(start)", "let v = dequeue()", "while v != null do", "  visit(v)", "  for u in neighbors(v) do", "    if discover(v, u) then", "      enqueue(u)", "    end", "  end", "  v = dequeue()", "end"])
para("Round Robin", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["while done_count() < count() do", "  if current_pid() == null and ready_count() == 0 then", "    idle_to_next()", "  end", "  if current_pid() == null and ready_count() > 0 then", "    dispatch()", "  end", "  if current_pid() != null then", "    if remaining() == 1 then", "      tick()", "      finish()", "    else", "      if quantum_left() == 1 then", "        tick()", "        preempt()", "      else", "        tick()", "      end", "    end", "  end", "end"])
para("LRU page replacement", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_lru()", "    load(frame, page_at(i))", "  end", "end"])
para("B+ tree insert", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["let node = root()", "let descending = 1", "while descending == 1 do", "  visit_node(node)", "  if is_leaf(node) == 1 then", "    descending = 0", "  else", "    let i = 0", "    while i < key_count(node) do", "      compare_key(node, i, insert_value())", "      i = i + 1", "    end", "    node = child_for(node, insert_value())", "  end", "end", "insert_key(node, insert_value())"])
para("Two-phase locking", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["begin(1)", "begin(2)", "focus(1)", "lock(0)", "let a = read_var(0)", "write_var(0, a+1)", "unlock(0)", "commit(1)", "focus(2)", "lock(1)", "let b = read_var(1)", "lock(0)", "let c = read_var(0)", "write_var(0, c+1)", "unlock(0)", "unlock(1)", "commit(2)"])

para("Insertion sort", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 1 to n-1 do", "  let j = i", "  while j > 0 and compare(j-1, j) > 0 do", "    swap(j-1, j)", "    j = j - 1", "  end", "end"])
para("Selection sort", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to n-1 do", "  let m = i", "  for j from i+1 to n-1 do", "    if compare(j, m) < 0 then", "      m = j", "    end", "  end", "  if m != i then", "    swap(i, m)", "  end", "end"])
para("Quick sort", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["def partition(lo, hi)", "  let pivot = hi", "  let i = lo", "  for j from lo to hi-1 do", "    if compare(j, pivot) < 0 then", "      swap(i, j)", "      i = i + 1", "    end", "  end", "  swap(i, hi)", "  return i", "end", "def quick(lo, hi)", "  if lo < hi then", "    let p = partition(lo, hi)", "    quick(lo, p-1)", "    quick(p+1, hi)", "  end", "end", "quick(0, n-1)"])
para("DFS", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["push(start)", "let v = pop()", "while v != null do", "  visit(v)", "  for u in neighbors(v) do", "    if discover(v, u) then", "      push(u)", "    end", "  end", "  v = pop()", "end"])
para("FCFS", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["while done_count() < count() do", "  if current_pid() == null and ready_count() == 0 then", "    idle_to_next()", "  end", "  if current_pid() == null and ready_count() > 0 then", "    dispatch()", "  end", "  if current_pid() != null then", "    if remaining() == 1 then", "      tick()", "      finish()", "    else", "      tick()", "    end", "  end", "end"])
para("Priority scheduling", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["while done_count() < count() do", "  if current_pid() == null and ready_count() == 0 then", "    idle_to_next()", "  end", "  if current_pid() == null and ready_count() > 0 then", "    pick_priority()", "    dispatch()", "  end", "  if current_pid() != null then", "    if remaining() == 1 then", "      tick()", "      finish()", "    else", "      tick()", "    end", "  end", "end"])
para("FIFO page replacement", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_fifo()", "    load(frame, page_at(i))", "  end", "end"])
para("Optimal page replacement", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_optimal()", "    load(frame, page_at(i))", "  end", "end"])
para("Serial transactions", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["begin(1)", "focus(1)", "let a = read_var(0)", "write_var(0, a+1)", "commit(1)", "begin(2)", "focus(2)", "let b = read_var(0)", "write_var(0, b+1)", "commit(2)"])
para("Lost update", 10, False, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["begin(1)", "begin(2)", "focus(1)", "let a = read_var(0)", "focus(2)", "let b = read_var(0)", "focus(1)", "write_var(0, a+1)", "commit(1)", "focus(2)", "write_var(0, b+1)", "commit(2)"])

subtitle("III.12 Data, code and reproducibility")
para("The repository is the artifact. Every reference program, pack oracle, test and screenshot used in this paper is "
     "present; the metrics script and the manuscript builder are checked in; the renderer is optional and its dependency is "
     "isolated in the Python service. The paper does not depend on a hosted account or a network call. This is deliberate: "
     "a reviewer should be able to reproduce the corpus on a laptop, and a learner should be able to use the SVG workbench "
     "with the Cinema service stopped.", indent=True)

subtitle("III.13 Threat model and limits")
para("Learner code is data. The parser and interpreter are the project's own; interpreted code cannot call eval, Function, "
     "dynamic import or any host API. The interpreter bounds steps, events, call depth, array length, graph size and list "
     "size. A run that exceeds a bound ends as Stopped: step limit rather than hanging the browser. Nothing from learner code "
     "is rendered as HTML; values are drawn as text by the renderer. These rules are tested by the sandbox and red-team "
     "suites.", indent=True)
para("The validator is a second boundary. It rejects unknown event types, unknown payload keys and wrong payload types; it "
     "replays every event and compares the final state; then it calls the pack oracle. A failed validation is never repaired "
     "by editing the trace. The UI can display an invalid run, but the label is downgraded to Fails or Error. The renderer "
     "never recomputes state; it reads stateAt and the SceneView adapter.", indent=True)
para("The remaining threat is semantic, not structural. A pack oracle can be wrong or incomplete, and a reference program can "
     "be authored with the same misconception as its oracle. The mutation and red-team suites reduce this risk by attacking "
     "the relation between program, trace and verdict, but an external implementation of each oracle is future work. The "
     "paper reports this limitation explicitly rather than treating 100% as proof of universal correctness.", indent=True)

title("Results and Discussion")
subtitle("IV.1 Reference corpus validity")
para("Table 10 reports the current corpus. All 1,250 reference runs complete, replay to the declared final state and are "
     "accepted by their pack oracle. This is a validity result for the shipped programs, not evidence that learners learn. "
     "The concurrency lost-update program is intentionally an anomaly: its oracle accepts the lost-update result, while the "
     "scene reports a conflict cycle and the inspector exposes the non-serializable schedule.", indent=True)
table(
    ["Pack", "Programs", "Runs", "Completion", "Replay valid", "Oracle accepted"],
    [
        ["Arrays", "5", "250", "100%", "100%", "100%"],
        ["Linked list", "4", "200", "100%", "100%", "100%"],
        ["Stack / queue", "2", "100", "100%", "100%", "100%"],
        ["Graph", "2", "100", "100%", "100%", "100%"],
        ["OS scheduling", "4", "200", "100%", "100%", "100%"],
        ["Page replacement", "3", "150", "100%", "100%", "100%"],
        ["B+ tree", "2", "100", "100%", "100%", "100%"],
        ["Concurrency", "3", "150", "100%", "100%", "100%"],
        ["Total", "25", "1,250", "100%", "100%", "100%"],
    ],
    [1.2, .75, .7, .95, .95, 1.05], 8,
    "Table 10: Reference-corpus validity (50 seeds per program).",
)
source()

subtitle("IV.1.1 Case study: lost update versus two-phase locking")
para("The concurrency pack is the clearest demonstration that the trace, the oracle and the presenter are separate. With "
     "the example input x=10, y=20, the serial program and the two-phase-locking program both finish with x=12 and a conflict "
     "edge from T1 to T2. The lost-update program also commits twice, but finishes with x=11 and two opposite conflict edges, "
     "so the conflict graph has a cycle and the schedule is not serializable. The scene displays this as a conflict cycle, "
     "while the oracle still accepts the shipped lost-update program because the program is explicitly the anomaly. The label "
     "therefore describes the program class, not an implied claim that the schedule is serializable.", indent=True)
table(
    ["Program", "Final x", "Conflict edges", "Serializable", "Events"],
    [
        ["Serial transactions", "12", "T1 to T2", "yes", "8"],
        ["Two-phase locking", "12", "T1 to T2", "yes", "15"],
        ["Lost update", "11", "T2 to T1 and T1 to T2", "no", "8"],
    ],
    [1.55, 0.8, 1.8, 0.95, 0.7], 8,
    "Table 11: Concurrency example on x=10, y=20.",
)
source()
para("A learner can fork the lost-update schedule, remove a lock from the 2PL program, or change an initial value. The "
     "challenger is compared with the pre-edit run; the divergence is marked on the timeline and the label is downgraded to "
     "Fails when the edited schedule no longer satisfies the oracle. This is the interaction that the static concurrency "
     "slide cannot provide.", indent=True)

subtitle("IV.1.2 Case study: page replacement policies")
para("The same input (three frames; reference string 1,2,3,4,1,2,5,1,2,3,4,5) produces different fault counts under different "
     "policies. FIFO yields three hits and nine faults; LRU yields two hits and ten faults; Optimal yields five hits and seven "
     "faults. The oracle re-simulates each policy and compares the final frames, the fault count and the eviction history. The "
     "policy difference is therefore measured, not merely narrated.", indent=True)
table(
    ["Policy", "Hits", "Faults", "Final frames"],
    [
        ["FIFO", "3", "9", "[5, 3, 4]"],
        ["LRU", "2", "10", "[3, 4, 5]"],
        ["Optimal", "5", "7", "[4, 2, 5]"],
    ],
    [1.4, 0.7, 0.8, 1.5], 8,
    "Table 12: Page-replacement example with three frames.",
)
source()

subtitle("IV.1.3 Case study: B+ tree split")
para("The B+ tree pack makes the structural transition visible rather than merely naming it. For the generated example "
     "keys 1,19,8,38,21,3,17,34,37,22 and insert value 18, the insert program visits the root and the correct leaf, inserts "
     "18, and the pack reducer splits a node and promotes 22. The final tree contains eight nodes and a new root; the oracle "
     "checks that leaves remain at one depth, separators are valid, every key is in the correct leaf and the visited path is "
     "a root-to-leaf chain. The search program on the same input visits [3, 0] and reports key 30; that path is also checked "
     "against the final tree.", indent=True)

figure(FIG / "metrics.png", "Figure 1: Measured reference-corpus accuracy and verification-suite sizes.", 3.35)
source()

para("The result table is intentionally split by pack. Aggregate success can hide a single program that has never been "
     "checked on an unsorted input or a boundary case. The per-program table makes the variation visible: a binary search "
     "trace is tiny, a merge or scheduling trace is larger, and the oracle must accept each one. The 100% values are not a "
     "ranking; they are a statement that the shipped reference corpus is internally valid. A learner run can still fail, and "
     "the failure label points to the step where the evidence broke.", indent=True)
para("Two implementation details matter for the result. First, the validator replays every event and rejects a trace whose "
     "declared final state does not match the replay; the pack oracle is applied only after replay succeeds. Second, the "
     "oracle is independent of src/lang, so a change in the interpreter cannot silently change the verdict. The concurrency "
     "oracle is the strongest example: it reconstructs the schedule, lock ownership and conflict graph from the trace rather "
     "than asking the program whether it is serializable.", indent=True)

subtitle("IV.2 Validation and robustness")
para("The validator suite rejects corrupted traces at 100% across sequence, payload, pre-state, final-state, summary and "
     "schema corruptions (1,000 seeds per cell over the original nine algorithms). The slowest measured validation was "
     "10.4 ms for a 992-event trace, below the 50 ms local threshold used by the benchmark. The TypeScript suite now contains "
     "981 tests, including property and fuzz tests, mutation sweeps and red-team attacks; the Python renderer suite has 58 "
     "tests. The red-team and mutation suites are the relevant adversarial evidence: a mutant is acceptable only when the "
     "oracle rejects it or when its final semantic state is genuinely equivalent.", indent=True)
table(
    ["Evidence", "Observation", "Scope"],
    [
        ["Reference corpus", "1,250/1,250 completed, replay-valid, oracle-accepted", "8 packs, 25 programs, 50 seeds"],
        ["Validator corruption", "100% rejection", "1,000 seeds per kind, 9 original algorithms"],
        ["Validator latency", "10.4 ms maximum measured", "992-event trace, local machine"],
        ["TypeScript tests", "981 passing", "unit, property, fuzz, mutation, red-team"],
        ["Python renderer tests", "58 passing", "schemas, cache, timing, geometry"],
        ["Fork suite", "13 passing", "data/decision/code prefixes and divergence"],
        ["Red-team suites", "146 passing", "break-code, mutation, sandbox, trace mutation, UI trust"],
        ["Accessibility", "0 axe violations", "landing and workbench after animation"],
        ["Manim segment", "6.9 s for a 10-step 1280×720 plan", "local Python 3.13, Manim 0.19.2, single run"],
    ],
    [1.55, 2.55, 2.5], 7.8,
    "Table 13: Verification and performance observations.",
)
source()

table(
    ["Suite", "Count", "What it covers"],
    [
        ["TypeScript total", "981", "unit, property, fuzz, mutation, red-team"],
        ["Fork suite", "13", "data, decision, code, prefix, divergence"],
        ["Red-team suites", "146", "break-code, mutation, sandbox, trace mutation, UI trust"],
        ["Library search", "12", "aliases, typos, tags, none-state"],
        ["Python renderer", "58", "schema, cache, timing, geometry"],
        ["Accessibility", "0 violations", "axe, landing and workbench"],
    ],
    [1.45, 1.0, 4.05], 8,
    "Table 14: Test and verification inventory.",
)
source()

table(
    ["Stage", "What is checked"],
    [
        ["schema", "run shape, event types, payload keys and types"],
        ["sequence", "contiguous seq, event_id, counts, canonical run id"],
        ["replay", "every event reduces the state; final_state matches"],
        ["invariants", "pack-specific structural/order checks"],
        ["postconditions", "pack oracle on the completed run"],
        ["limits", "steps, events, call depth, array/graph/list sizes"],
    ],
    [1.2, 4.7], 8,
    "Table 15: Validation stages in contract order.",
)
source()
table(
    ["Limit", "Value"],
    [
        ["steps per run", "200,000"],
        ["events per run", "5,000"],
        ["call depth", "64"],
        ["array elements", "32"],
        ["graph nodes / edges", "24 / 80"],
        ["linked-list nodes", "32"],
    ],
    [2.2, 1.6], 8,
    "Table 16: Hard limits enforced by the interpreter and validator.",
)
source()
with open(ROOT / "metrics-results.json", "r", encoding="utf-8") as handle:
    metrics = json.load(handle)
table(
    ["Pack", "Program", "Runs", "Oracle", "Mean events", "Mean ms"],
    [
        [entry["packId"], entry["programId"], entry["runs"],
         f"{entry['oracleAccuracy'] * 100:.0f}%",
         f"{entry['meanEvents']:.1f}", f"{entry['meanRunMs']:.2f}"]
        for entry in metrics["programs"]
    ],
    [1.15, 1.65, .55, .65, .85, .65], 7.4,
    "Table 17: Per-program reference metrics (50 seeds each).",
)
source()
para("The per-program table is intentionally included rather than only the aggregate: a valid corpus can hide one failing "
     "program. All 25 rows are at 100% oracle acceptance; the mean event count and mean run time make the variation between "
     "tiny search traces and larger scheduling or merge traces visible. Timings are local Node measurements and are not a "
     "browser latency claim.", indent=True)

subtitle("IV.2.1 Scheduling example")
para("On the shipped scheduling example, Priority Scheduling finishes with the Gantt sequence P1 [0,4], P2 [4,7], P3 [7,8] "
     "and a makespan of 8. FCFS, SJF and Round Robin produce different sequences on the same input; the oracle re-simulates "
     "each policy. This is a concrete case where the same visual template carries four different oracle classes without a "
     "new drawing component.", indent=True)
table(
    ["Policy", "Oracle rule", "Makespan"],
    [
        ["FCFS", "ready queue head", "8"],
        ["SJF", "shortest remaining burst", "8"],
        ["Round Robin", "quantum preemption", "8"],
        ["Priority", "lowest priority number", "8"],
    ],
    [1.4, 2.65, .8], 8,
    "Table 18: Scheduling policies on the shipped example.",
)
source()


table(
    ["Parameter", "Operational definition", "Current evidence"],
    [
        ["Reference oracle acceptance", "accepted reference runs / all reference runs", "1,250 / 1,250"],
        ["Replay validity", "runs whose events replay to final_state / runs", "1,250 / 1,250"],
        ["Completion", "runs ending completed / runs", "1,250 / 1,250"],
        ["Fork equivalence", "data forks equal to a fresh run on edited input", "fork suite: 13 tests"],
        ["Divergence accuracy", "firstDivergence equals the first re-executed difference", "fork suite: 13 tests"],
        ["Label precision", "labels that do not claim more than evidence", "label and UI-trust suites"],
        ["Search precision@1", "welcome query resolves to intended program / queries", "12 library tests"],
        ["Animation-step fidelity", "video frame state hash equals SVG state hash", "timing/schema tests; full goldens pending"],
        ["Pixel/geometry parity", "Pillow and Manim draw the same plan", "shared planner tests; goldens pending"],
        ["Learner gain", "pre/post/delayed score difference", "not yet measured"],
    ],
    [1.35, 2.35, 1.35], 7.4,
    "Table 19: Accuracy and parameter register. The last row is planned, not measured.",
)
source()
para("The accuracy register makes the main claim precise: 100% is reference-corpus oracle acceptance, not learner accuracy. "
     "A learner run is accurate only when its replay and oracle checks pass, and the label reports which evidence exists. "
     "The 50-seed corpus uses deterministic generated inputs, so a second run on the same seed is reproducible. The metrics "
     "script reports mean and p95 latency per program but the manuscript reports only the aggregated reference validity and "
     "the single worst validator latency; the full per-program timings are in metrics-results.json.", indent=True)

subtitle("IV.3 Forks, decisions and labels")
para("The fork suite verifies that a data fork equals a fresh run on the edited input, that a decision fork changes only the "
     "events at or after the chosen builtin call, and that a code fork restarts with the edited source. The UI exposes data "
     "editing on every pack through the adapter, and decision forks where a real branch exists: array comparisons, graph "
     "discoveries, B+ tree key comparisons, SJF ready-process comparisons and page-replacement victim choices. A validation "
     "failure downgrades a neutral fork label, so a branch that no longer satisfies its oracle is shown as Fails, not as "
     "Reference code, edited input. This is the trust-label precision property: the label may understate evidence, never "
     "overstate it.", indent=True)

subtitle("IV.4 Cinema and visual continuity")
para("The Manim backend is not a video of static screenshots. It groups the shared frame plan by semantic step and plays one "
     "Transform per step, FadeIn for new entities, FadeOut for removed entities and a Circumscribe focus cue; the SVG "
     "primitives animate CSS transforms and bar width so identity is preserved in both views. On the development machine, a "
     "ten-step 1280×720 Scheduler segment rendered in 6.9 s through Manim 0.19.2; smaller two- and three-step segments "
     "rendered in 3.5-4.5 s. These numbers are a local feasibility observation, not a throughput claim. The deterministic "
     "Pillow backend remains available for speed and for environments without Manim.", indent=True)


subtitle("IV.5 Concept coverage")
para("Figure 2 summarises the program distribution. The systems packs are the main expansion over array-only visualisers: "
     "four scheduling policies, three paging policies, B+ tree search and insert, and three transaction schedules. The "
     "concurrency pack is the distinctive case. The learner can edit the schedule, remove a lock or fork the code; the oracle "
     "rebuilds the conflict graph, checks lock discipline and final values, and the scene reports whether the result is "
     "serializable. The lost-update program is a first-class trace rather than a slide.", indent=True)
figure(FIG / "coverage.png", "Figure 2: Program coverage by Topic Pack (25 programs).", 5.2)
source()

subtitle("IV.6 Discussion and limitations")
para("The results support three claims. First, a small interpreter plus independent pack oracles can validate a diverse "
     "reference corpus without trusting generated code. Second, a run tree can make the object of interaction the trace "
     "itself: values, decisions and code are all editable, and the consequence is visible at a divergence. Third, one replayed "
     "state can drive both an authoritative interactive stage and a content-addressed cinematic presenter, so a fork reuses "
     "the prefix and only the suffix is re-rendered. The systems packs demonstrate that a new subject does not require a new "
     "engine.", indent=True)
para("The limitations are equally clear. The current evidence is corpus validity, not a controlled learner study. The "
     "'first in the world' framing for forkable concurrency is a claim to validate against prior art, not an established "
     "historical result. The concurrency model currently uses two transactions and no abort; deadlock, wait-for graphs and "
     "isolation levels are natural extensions. Non-array data forks are fresh branches rather than checkpoint-prefix forks, "
     "so their prefix reuse is weaker than the array path. Cinema timings are local and single-run, and the 60 fps target is "
     "not yet measured in a browser benchmark. Finally, the reference oracle acceptance of 100% is expected and should not be "
     "reported as a learning effect.", indent=True)

# ---------------------------------------------------------------- V
subtitle("IV.6.1 Implications for practice and research")
para("For practice, the design suggests a simple rule: present a trace, let the learner change one thing, and show the "
     "consequence before showing another feature. The fork popover is deliberately narrow for this reason. For research, the "
     "same trace and label can be logged without storing free text, so a study can compare diagnosis accuracy across arms "
     "without a second instrument. The pack contract also makes a replication cheap: a new subject is an oracle and data, "
     "not a new engine. The next study should test whether forking improves first-divergence diagnosis and delayed retention "
     "relative to passive Cinema, and whether the label is understood as evidence rather than as a grade.", indent=True)
para("The main engineering implication is that correctness evidence should be a first-class output. A trace file that carries "
     "its validation hash, oracle verdict and divergence is easier to share, audit and reproduce than a video alone. The "
     "same is true for teaching: an instructor can inspect the evidence card without running the browser. The current "
     "implementation exposes that evidence in the inspector and in the metrics script; a future version should export it as a "
     "small JSON certificate alongside the MP4.", indent=True)

subtitle("IV.7 Threats to validity")
para("Internal validity. The reference corpus is generated by the same packs that define the inputs; the oracle is "
     "independent of the interpreter but not of the pack author. Mutation and red-team suites reduce this risk, but they do "
     "not replace an external implementation of each oracle. The concurrency oracle is independent of src/lang and rebuilds "
     "the conflict graph from the schedule; it is still authored by the same project.", indent=True)
para("External validity. The corpus covers eight packs and 25 programs, not every algorithm or every isolation level. The "
     "concurrency model has two transactions and no abort; deadlock, wait-for graphs and snapshot isolation are future work. "
     "The UI study has not been run, so claims about learning remain hypotheses. The 1,250-run corpus is a validity check, "
     "not a representative sample of learner programs.", indent=True)
para("Construct validity. Accuracy is reported as separate quantities: replay accuracy, oracle acceptance, fork equivalence, "
     "divergence accuracy and label precision. A single accuracy number would hide which stage is being measured. The label "
     "property is deliberately one-sided: a label may understate evidence, never overstate it.", indent=True)
para("Conclusion validity. The Manim timings are single local runs and are not a throughput benchmark. The 60 fps target is "
     "not yet measured in a browser. The first-in-the-world claim for forkable concurrency is a claim to validate with a "
     "prior-art search, not a historical assertion.", indent=True)

subtitle("IV.7.1 Measurement protocol")
para("All reported corpus numbers use 50 deterministic seeds per program. A run is counted only after the pack input schema "
     "accepts the generated input. Completion, replay validity and oracle acceptance are computed per program and then "
     "summed, so a single failing program cannot disappear in an average. The test suites are run on the same branch as the "
     "manuscript; renderer tests are run with Python 3.13 and Manim 0.19.2. The validator corruption suite is a legacy "
     "benchmark over the original nine algorithms and is reported separately from the 25-program corpus. Timings are local "
     "single-run measurements; no confidence interval is claimed for them. The planned learner study uses the four existing "
     "arms and reports pre/post/delayed scores, prediction accuracy and first-divergence diagnosis, with the seed and "
     "exclusion policy fixed before analysis.", indent=True)

subtitle("IV.7.2 Planned learner study")
para("The existing study module already supports four arms and block randomisation. A confirmatory study should fix the "
     "sample size and analysis before collecting data. Table 20 lists the planned parameters; these are targets, not "
     "results. The primary outcome is first-divergence diagnosis on unseen inputs; secondary outcomes are post-test score, "
     "prediction accuracy, time on task and delayed retention. The label-comprehension question should be analysed separately "
     "so that a learning effect is not confused with a wording effect.", indent=True)
table(
    ["Parameter", "Planned value"],
    [
        ["Arms", "text, SVG, passive Cinema, interactive Cinema"],
        ["Design", "block randomisation, four learners per block"],
        ["Primary outcome", "first-divergence diagnosis on unseen inputs"],
        ["Secondary outcomes", "pre/post/delayed score, prediction accuracy, time on task"],
        ["Reporting", "effect size with confidence interval, exclusions, limitations"],
    ],
    [1.45, 3.5], 7.8,
    "Table 20: Planned learner-study parameters (targets, not results).",
)
source()

subtitle("IV.9 What 100% does and does not mean")
para("The 100% in Table 10 is expected: the reference programs are shipped with the packs and the generated inputs are "
     "deterministic. Its value is that the corpus is valid, not that the system teaches better. A learner run is accurate "
     "only when replay and the pack oracle both pass; a run may complete and still fail the oracle, which is exactly what the "
     "Break the Code interaction is designed to expose. The label therefore distinguishes reference, checked, failed, error "
     "and stopped instead of collapsing them into a grade.", indent=True)
para("Accuracy has several dimensions in this system. Replay accuracy asks whether the events reproduce the declared state. "
     "Oracle accuracy asks whether the completed result satisfies the subject's independent checker. Fork equivalence asks "
     "whether an edited branch is the same as a fresh run on that edit. Divergence accuracy asks whether the first differing "
     "event is reported at the right position. Label precision asks whether the displayed sentence claims more than those "
     "checks support. Search accuracy asks whether a welcome-page query resolves to the intended program. Animation fidelity "
     "asks whether the video frame corresponds to the same state hash as the SVG. Reporting only one of these would hide the "
     "others.", indent=True)

subtitle("IV.7.3 Metric definitions in one place")
table(
    ["Metric", "Definition", "Scope"],
    [
        ["Completion", "completed runs / runs", "reference corpus"],
        ["Replay validity", "events replay to declared final state / runs", "reference corpus"],
        ["Oracle acceptance", "oracle accepts completed run / runs", "reference corpus"],
        ["Fork equivalence", "edited fork equals fresh run on edit / forks", "fork suite"],
        ["Divergence accuracy", "first divergence equals re-execution / pairs", "fork suite"],
        ["Label precision", "labels not stronger than evidence / labels", "label tests"],
        ["Search precision@1", "query resolves to intended program / queries", "library tests"],
        ["Animation fidelity", "video state hash = SVG state hash / steps", "Cinema tests"],
    ],
    [1.35, 2.5, 1.3], 7.4,
    "Table 21: Metric definitions and scope.",
)
source()
para("The definitions are deliberately operational. A reviewer can recompute every number from the repository: the "
     "metrics script writes the corpus values, the test suites exercise the fork and label properties, and the renderer "
     "tests exercise the shared plan. The last two rows are the least mature: state-hash equality is tested on the schema "
     "and timing level, while a full pixel-golden set for every template is future work.", indent=True)
para("The comparison with prior systems is therefore not a claim that TraceViz renders better Manim than a generator. It is "
     "a claim about the evidence chain: a trace, a fork, an oracle verdict and one presentation plan. A generator can produce "
     "a more cinematic frame; TraceViz can say which step the frame represents and whether the run is still valid. Those are "
     "different objectives and should be evaluated separately.", indent=True)

subtitle("IV.11 Results by research question")
para("RQ1 is answered by the reference corpus: 1,250 runs complete, replay and pass their pack oracles. The result is "
     "strong because the shipped programs are authored with the packs, but it is exactly the validity result needed before "
     "learner evidence can be interpreted. RQ2 is answered by the fork suite: data forks equal fresh runs on the same edit, "
     "decision forks change only the chosen boundary, and the first divergence is reported. RQ3 is answered in part: one "
     "scene/recipe plan drives both SVG and Manim, and a local 10-step segment renders in 6.9 s; a browser frame-rate study "
     "and full pixel goldens remain. RQ4 is planned, not answered.", indent=True)
para("The pack-level view is also informative. Scheduling and paging use the same template but different oracle classes; "
     "the B+ tree uses a structural oracle; concurrency uses a conflict-graph oracle. The fact that one trace contract covers "
     "all four is the practical evidence for the Topic Pack claim. The same result also shows the boundary: a new subject "
     "still needs an oracle and, when the structure is new, a template; the engine is shared, not the semantics.", indent=True)
table(
    ["RQ", "Current answer", "Remaining work"],
    [
        ["RQ1", "1,250/1,250 complete, replay, oracle-accepted", "external oracle implementations"],
        ["RQ2", "13 fork tests; data/decision/code prefixes", "more conflict schedules"],
        ["RQ3", "shared plan; 6.9 s local segment", "browser fps; pixel goldens"],
        ["RQ4", "four-arm study module exists", "controlled learner study"],
    ],
    [0.55, 2.65, 2.0], 7.6,
    "Table 22: Results by research question.",
)
source()

subtitle("IV.12 Comparison with prior work")
para("The comparison is not a horse race. Python Tutor runs real Python and remains the best-known step-through tool; TraceViz "
     "does not run Python and therefore cannot replace it for arbitrary programs [24]. Whyline answers why/why-not questions "
     "over a trace; TraceViz offers a smaller, deterministic vocabulary and a fork tree [22]. ALGOGEN generates traces at "
     "scale and reports aggregate task success; TraceViz reports a per-run verdict and a label [26]. LLM2Manim generates a "
     "cinematic result; TraceViz keeps the video downstream of a replay and can use Manim for the same semantic steps [5].", indent=True)
para("The closest conceptual overlap is the trace/render split. ALGOGEN demonstrated that a deterministic renderer can consume "
     "a generated trace; TraceViz adds learner edits, a branch label and a serializability oracle for concurrency. The "
     "contribution should therefore be read as a new evidence object, not as a replacement for every visualiser. A user can "
     "still prefer Python Tutor for arbitrary Python or LLM2Manim for a polished one-off explainer.", indent=True)
para("This positioning also suggests the right evaluation. A future study should compare diagnosis and retention, not "
     "animation beauty. The four arms already separate text, SVG, passive Cinema and interactive Cinema; the primary outcome "
     "should be the first divergent step a learner can identify on an unseen edit, with label comprehension as a secondary "
     "outcome. That design would test the claim rather than the implementation.", indent=True)

subtitle("IV.8 Future work")
para("Three extensions are immediate. The concurrency pack should grow from two transactions to three or more, with abort and "
     "rollback, a wait-for graph and explicit isolation levels. That turns the present lost-update demonstration into a "
     "deadlock and isolation-level workbench without changing the trace contract. The second extension is a controlled study "
     "across the four existing arms (text, SVG, passive Cinema, interactive Cinema), with pre/post/delayed tests and "
     "first-divergence diagnosis as the primary outcome. The third is an exportable evidence certificate: the run, label, "
     "validation hash, oracle name and divergence as a small JSON file beside the MP4.", indent=True)
para("On the generation side, the LLM interface is deliberately a stub. A future version may draft TraceScript, but the draft "
     "must pass the same interpreter and oracle gates and be labelled AI-drafted; the model must never supply state, answers "
     "or code that bypasses the pack. The present results suggest that this is a safe place to add assistance because the "
     "evidence path does not change.", indent=True)

table(
    ["Parameter", "Value", "Scope"],
    [
        ["Reference runs", "1,250", "8 packs, 25 programs, 50 seeds"],
        ["Completion", "100%", "same corpus"],
        ["Replay validity", "100%", "same corpus"],
        ["Oracle acceptance", "100%", "same corpus"],
        ["TypeScript tests", "981", "unit, property, fuzz, mutation, red-team"],
        ["Python renderer tests", "58", "schemas, cache, timing, geometry"],
        ["Fork suite", "13", "data, decision, code, prefix, divergence"],
        ["Red-team suites", "146", "break-code, mutation, sandbox, trace mutation, UI trust"],
        ["Accessibility", "0 violations", "axe, landing and workbench"],
        ["Manim segment", "6.9 s", "10-step 1280×720, local, single run"],
    ],
    [1.45, 1.0, 3.0], 7.6,
    "Table 23: Parameter summary. Corpus validity is not a learning effect.",
)
source()
para("The table is a compact register of every measured parameter used in the claims; the per-program breakdown is Table 17 "
     "and the accuracy definitions are Table 19. A reader can therefore distinguish a validity result from a learning result "
     "without reading the implementation.", indent=True)

subtitle("IV.10 Reviewer-facing claim register")
para("The paper makes four claims and each has a specific evidence boundary. The engine claim is corpus validity: the "
     "reference programs complete, replay and pass their oracles on 1,250 generated runs. The fork claim is confined to the "
     "fork suite: data forks equal fresh runs on the same edit, decision forks change only the chosen boundary, and the first "
     "divergence is reported. The Cinema claim is feasibility: one plan drives SVG and Manim and a local segment renders in "
     "6.9 s. The concurrency claim is a worked case study and an independent conflict-graph oracle, not a production "
     "isolation-level implementation. None of these is a learning claim.", indent=True)
table(
    ["Claim", "Evidence", "Not claimed"],
    [
        ["Trace correctness", "1,250/1,250 completion, replay, oracle", "all possible programs"],
        ["Fork correctness", "13 fork tests", "all conflict schedules"],
        ["Cinema feasibility", "6.9 s local segment", "60 fps or throughput"],
        ["Concurrency novelty", "lost-update/2PL case + oracle", "first historical claim"],
        ["Learning", "design + study module", "measured gain (not run)"],
    ],
    [1.25, 2.3, 1.9], 7.6,
    "Table 24: Claim register: what the evidence supports and what it does not.",
)
source()

table(
    ["Pack", "Contract", "Wrong program", "Mutation", "Renderer"],
    [
        ["Arrays", "yes", "yes", "yes", "yes"],
        ["Linked list", "yes", "yes", "yes", "yes"],
        ["Stack / queue", "yes", "yes", "yes", "yes"],
        ["Graph", "yes", "yes", "yes", "yes"],
        ["OS scheduling", "yes", "n/a", "yes", "yes"],
        ["Page replacement", "yes", "n/a", "yes", "yes"],
        ["B+ tree", "yes", "n/a", "yes", "yes"],
        ["Concurrency", "yes", "n/a", "yes", "yes"],
    ],
    [1.3, .85, 1.1, .85, .9], 8,
    "Table 25: Pack-level test coverage. n/a means no hand-written wrong-program fixture yet.",
)
source()

subtitle("IV.13 What would change the conclusions")
para("The conclusions would change if the reference corpus were not replay-valid on a larger or independently generated "
     "input set, if data forks diverged from fresh runs on the edited input, or if a label claimed success for a run that the "
     "oracle rejects. The first is a corpus question, the second a fork question and the third a trust question; each has a "
     "direct test in the repository. A negative result on any of them would narrow the paper rather than invalidate the "
     "architecture, because the architecture separates the stages that produce the evidence.", indent=True)
para("A learner study could also change the emphasis. If forking does not improve first-divergence diagnosis relative to "
     "passive Cinema, the interactive claim would become a design hypothesis rather than an observed benefit. If label "
     "comprehension is low, the wording would need work even if the oracle is correct. These are empirical questions; the "
     "current paper supplies the instrument and the baseline, not the final answer.", indent=True)
para("For a conference reviewer, the safest reading is therefore: the artifact is complete and auditable, the reference "
     "corpus is valid, the fork and label properties are tested, and the learning and prior-art claims are explicitly marked "
     "as future work. That is a narrower but stronger claim than an unsupported 'first' or an unsupported learning gain.", indent=True)

table(
    ["Pack", "Programs", "Runs", "Oracle", "Test classes"],
    [
        ["Arrays", "5", "250", "100%", "contract, wrong, mutation, renderer"],
        ["Linked list", "4", "200", "100%", "contract, wrong, mutation, renderer"],
        ["Stack / queue", "2", "100", "100%", "contract, wrong, mutation, renderer"],
        ["Graph", "2", "100", "100%", "contract, wrong, mutation, renderer"],
        ["OS scheduling", "4", "200", "100%", "contract, mutation, renderer"],
        ["Page replacement", "3", "150", "100%", "contract, mutation, renderer"],
        ["B+ tree", "2", "100", "100%", "contract, mutation, renderer"],
        ["Concurrency", "3", "150", "100%", "contract, mutation, renderer"],
    ],
    [1.1, .65, .55, .6, 2.3], 7.4,
    "Table 26: Per-pack results and test classes.",
)
source()
para("The per-pack table is the shortest honest summary of the work: every pack has a contract test and a mutation test, "
     "most have a hand-written wrong-program fixture, and every shipped program is accepted on every generated seed. It does "
     "not say that every possible learner program is accepted; that is the job of the checks and the label.", indent=True)

subtitle("IV.14 Practical implications")
para("For a course, the artifact suggests a different assignment. Instead of asking students to watch an animation and "
     "answer a quiz, ask them to break a run and locate the first divergence. The label gives the instructor a compact "
     "record of what was checked, and the run tree shows which edits the student explored. The concurrency pack makes this "
     "especially direct: a student can remove a lock and defend why the resulting schedule is or is not serializable.", indent=True)
para("For a teaching assistant, the evidence card is more useful than a screenshot. It names the step, the expected and "
     "actual values, the oracle class and the validation result. A branch that fails is not a black box; it is a precise "
     "claim that can be discussed in office hours. The same record can be exported and attached to a report.", indent=True)
para("For a researcher, the pack contract is a replication unit. A new oracle can be added without changing the interpreter; "
     "a new template can be added without changing the fork engine; a new study arm can reuse the same run tree and labels. "
     "This reduces the cost of asking a new question, which is the practical reason to keep the architecture split into "
     "small modules.", indent=True)
para("For a tool builder, the lesson is to make evidence visible before making presentation richer. A cinematic frame is "
     "valuable only if the underlying step is trustworthy; a label is valuable only if it is not a grade. TraceViz tries to "
     "keep both visible at once, with the SVG stage as the authority and the Cinema film as the invitation.", indent=True)

table(
    ["Corruption kind", "Rejection"],
    [
        ["seq gap", "100%"],
        ["seq duplicate", "100%"],
        ["unknown type", "100%"],
        ["payload missing", "100%"],
        ["payload extra", "100%"],
        ["payload type", "100%"],
        ["compare stale", "100%"],
        ["swap stale", "100%"],
        ["write stale", "100%"],
        ["queue / stack stale", "100%"],
        ["set-var stale", "100%"],
        ["final state", "100%"],
        ["summary count", "100%"],
        ["schema version", "100%"],
        ["source line", "100%"],
    ],
    [2.25, 1.0], 7.4,
    "Table 27: Validator corruption matrix; 1,000 seeds per cell on the original nine algorithms.",
)
source()
para("The corruption matrix is included because the trust label is only as good as the validator behind it. Each row is a "
     "deliberate mutation of a valid trace; the validator must reject it before the oracle is consulted. The matrix is not a "
     "proof that every corruption is caught, but it is a reproducible adversarial baseline and a direct input to the label.", indent=True)

title("Conclusion")
para("TraceViz treats a run as both the object of learning and the object of evidence. A deterministic interpreter emits "
     "typed events; independent Topic Pack oracles judge each branch; a run tree makes values, decisions and code forkable; "
     "and a content-addressed Cinema presenter renders the same semantic steps in Manim while keeping SVG authoritative. The "
     "reference corpus of eight packs and 25 programs is complete, replay-valid and oracle-accepted on 1,250 generated runs, "
     "and the validator, mutation and red-team suites provide adversarial evidence. The most distinctive contribution is the "
     "forkable concurrency schedule with an independent serializability oracle. The next step is a controlled learner study "
     "and an explicit prior-art comparison; the present paper establishes the architecture, the trust boundary and the "
     "reproducible reference evidence, not a learning effect.", indent=True)

title("References")
refs = [
    "[1] T. Ku et al., “TheoremExplainAgent: Towards multimodal explanations for theorem understanding,” ACL 2025, vol. 1, pp. 6663-6684. DOI: 10.18653/v1/2025.acl-long.332.",
    "[2] Y. Chen, Y. Lin, and J. Shou, “Code2Video: A code-centric paradigm for educational video generation,” arXiv:2510.01174, 2025.",
    "[3] X. Ji et al., “EduVisBench: A benchmark for evaluating pedagogical visualization,” ICLR 2026; arXiv:2505.16832.",
    "[4] J. Lopez, C. Hinojosa, and B. Ghanem, “SGA: Symbolic layout verification for generated diagrams,” Findings of EMNLP 2026. DOI: 10.18653/2026.findings-emnlp.454.",
    "[5] A. Joshi et al., “LLM2Manim: Generating Manim animations from text,” arXiv:2604.05266, 2026. DOI: 10.48550/arXiv.2604.05266.",
    "[6] G. Noviello et al., “AI-generated traces for novice programmers,” ITiCSE 2026. DOI: 10.1145/3803400.3809346.",
    "[7] Y. Wang et al., “EE-Eval: Evaluating interactivity of generated explorables,” AIED 2026, LNCS. DOI: 10.1007/978-3-032-29755-6_9.",
    "[8] L. Gao et al., “PAL: Program-aided language models,” ICML 2023, PMLR 202, pp. 10764-10799.",
    "[9] Q. Lyu et al., “Faithful chain-of-thought reasoning,” IJCNLP-AACL 2023. DOI: 10.18653/v1/2023.ijcnlp-main.20.",
    "[10] A. Gu et al., “CRUXEval: A benchmark for code reasoning, understanding and execution,” ICML 2024, PMLR 235, pp. 12931-12950.",
    "[11] J. Chen et al., “REval: Evaluating runtime behavior reasoning,” ICSE 2025; arXiv:2403.16437.",
    "[13] C. D. Hundhausen, S. A. Douglas, and J. T. Stasko, “A meta-study of algorithm visualization effectiveness,” J. Visual Languages and Computing, vol. 13, no. 3, pp. 259-290, 2002. DOI: 10.1006/jvlc.2002.0237.",
    "[14] T. L. Naps et al., “Exploring the role of visualization and engagement in computer science education,” ITiCSE Working Group 2002. DOI: 10.1145/960568.782998.",
    "[15] M. D. Byrne, R. Catrambone, and J. T. Stasko, “Evaluating animations as student aids in learning computer algorithms,” Computers & Education, vol. 33, no. 4, pp. 253-278, 1999. DOI: 10.1016/S0360-1315(99)00023-8.",
    "[16] B. Tversky, J. B. Morrison, and M. Betrancourt, “Animation: can it facilitate?,” Int. J. Human-Computer Studies, vol. 57, no. 4, pp. 247-262, 2002. DOI: 10.1006/ijhc.2002.1017.",
    "[17] J. Sorva, V. Karavirta, and L. Malmi, “A review of generic program visualization systems for introductory programming education,” ACM Trans. Computing Education, vol. 13, no. 4, pp. 1-64, 2013. DOI: 10.1145/2490822.",
    "[18] J. Sorva, J. Lönnberg, and L. Malmi, “Students’ ways of experiencing visual program simulation,” Computer Science Education, vol. 23, no. 3, pp. 207-238, 2013. DOI: 10.1080/08993408.2013.807962.",
    "[19] G. L. Nelson, B. Xie, and A. J. Ko, “Comprehension first: Evaluating a novel pedagogy and tutoring system for program tracing,” ICER 2017. DOI: 10.1145/3105726.3106178.",
    "[20] M. T. H. Chi and R. Wylie, “The ICAP framework: Linking cognitive engagement to active learning outcomes,” Educational Psychologist, vol. 49, no. 4, pp. 219-243, 2014. DOI: 10.1080/00461520.2014.965823.",
    "[21] C. S. Große and A. Renkl, “Finding and fixing errors in worked examples,” Learning and Instruction, vol. 17, no. 6, pp. 612-634, 2007. DOI: 10.1016/j.learninstruc.2007.09.008.",
    "[22] A. J. Ko and B. A. Myers, “Debugging reinvented: Asking and answering why and why not questions about program behavior,” ICSE 2008, pp. 301-310. DOI: 10.1145/1368088.1368130.",
    "[23] S. Fincher et al., “Notional machines in computing education,” ITiCSE Working Group 2020. DOI: 10.1145/3437800.3439202.",
    "[24] P. J. Guo, “Online Python Tutor: Embeddable web-based program visualization for CS education,” SIGCSE 2013. DOI: 10.1145/2445196.2445368.",
    "[25] H. Bastani et al., “Generative AI without guardrails can harm learning,” PNAS, vol. 122, no. 26, 2025. DOI: 10.1073/pnas.2422633122.",
    "[26] Y. Liao et al., “ALGOGEN: Generating algorithm traces with LLMs,” arXiv:2605.12159, 2026.",
]
for ref in refs:
    reference(ref)

footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
page_number(footer)

doc.core_properties.title = "TraceViz: Forkable, Oracle-Verified Execution Traces with Content-Addressed Manim Cinema for Systems Education"
doc.core_properties.subject = "Verified algorithm visualization, execution traces, Topic Packs, Manim cinema"
doc.core_properties.author = "Dr. Vijayendra Gaikwad, Prasoon Amol Bodke, Atharv Deepak Bodkhe, Pranav Girish Chaudhari, Daksh Nitin Chaukhande"
doc.core_properties.keywords = "verified visualization; execution traces; algorithm education; topic packs; Manim; concurrency"
for name in ["TraceViz_IEEE_Manuscript.docx", "TraceViz_IEEE_Sections_Manuscript.docx"]:
    doc.save(OUT / name)
    print("wrote", OUT / name)
