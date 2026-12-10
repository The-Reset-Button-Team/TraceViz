"""Build the JETIA-format TraceViz manuscript (DOCX).

Run: python scripts/make_manuscript.py
Output: docs/manuscript/TraceViz_IEEE_Appendix_Manuscript.docx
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
    p = para(text, 10, True, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
    p.paragraph_format.keep_with_next = True


def subtitle(text):
    p = para(text, 10, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=3)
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
        run_style(p.add_run(line), 7.6)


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


def table(headers, rows, widths=None, size=8.5, cap=None):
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
        run_style(p.add_run(h), size, True)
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
    run_style(p.add_run(text), 8)


def page_number(p):
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    p.add_run()._r.addnext(fld)


# ---------------------------------------------------------------- front matter
para("TraceViz: Forkable, Oracle-Verified Execution Traces with Content-Addressed Manim Cinema for Systems Education",
     24, True, align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
para("Dr. Vijayendra Gaikwad, Prasoon Amol Bodke, Atharv Deepak Bodkhe, Pranav Girish Chaudhari, Daksh Nitin Chaukhande",
     11, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
para("Department of Computer Engineering, Vishwakarma Institute of Technology (VIT), Pune, Maharashtra, India",
     10, align=WD_ALIGN_PARAGRAPH.CENTER, after=2, color=MUTED)
para("Corresponding author: Dr. Vijayendra Gaikwad.",
     9, align=WD_ALIGN_PARAGRAPH.CENTER, after=10, color=MUTED)
para("Abstract—Process-based topics such as B+ tree insertion, CPU scheduling, page replacement and transaction isolation "
     "are difficult because correctness depends on intermediate states, not only the final answer. Existing visualisers "
     "replay a fixed trace, generated animations can be semantically wrong, and concurrency is usually a static schedule. "
     "We present TraceViz, a browser-first workbench that treats the execution trace as the unit of interaction and evidence. "
     "A deterministic TraceScript interpreter emits typed events; independent Topic Pack oracles validate each run; a fork "
     "engine branches by changing a value, a decision or the code; and one replayed state feeds an authoritative SVG stage "
     "and a content-addressed Manim film. We ship eight Topic Packs and 25 programs, including OS scheduling, page "
     "replacement, B+ tree and concurrency. On 1,250 reference runs, completion, replay validity and oracle acceptance are "
     "100%; the validator suite rejects corrupted traces and the red-team and mutation suites pass. The distinctive "
     "contribution is a forkable transaction schedule judged by a serializability oracle and co-rendered as SVG and video. "
     "Learner effects and a formal prior-art claim remain future work.",
     9, True, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=6)
para("Index Terms—verified visualization, execution traces, algorithm education, topic packs, Manim, concurrency.",
     9, True, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=10)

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
title("I. INTRODUCTION")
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
title("II. THEORETICAL REFERENCE")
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
para("The comparison in Table 1 is deliberately narrow. Python Tutor executes real Python and is the closest product analogue, "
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
    "Table 1b: What the closest systems verify and what the learner can change.",
)
source()

subtitle("II.6 Why a fixed event catalogue")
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

subtitle("II.7 Research questions and measures")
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
    "Table 19: Research questions and primary measures.",
)
source()
para("The measures are deliberately separate. A single accuracy percentage would conflate replay correctness, oracle "
     "agreement, fork equivalence and learning. The paper reports each quantity with its unit and scope; the learner-effect "
     "measure is explicitly marked as future work.", indent=True)

subtitle("II.8 Why a trace is a better unit than a prompt")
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

subtitle("II.4 Research gaps and the novelty claim")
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

subtitle("II.5 Design implications")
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
    "Table 1: Comparison with representative trace and animation systems.",
)
source()

# ---------------------------------------------------------------- III
title("III. MATERIALS AND METHODS")
subtitle("III.1 Architecture and trust boundary")
para("Figure 1 shows the data path. TraceScript and an input produce typed VTA events. The validator replays the events and "
     "the pack oracle judges the run. The fork engine stores the run tree and creates data, decision and code branches. The "
     "renderer reads only Run and stateAt data; it never imports the interpreter, fork or learn modules. The Cinema builder "
     "turns the same replayed states and recipes into a data-only CinemaScript, which the optional Manim or Pillow service "
     "renders into segments. The SVG stage remains authoritative and offline; the video is a presenter.", indent=True)
figure(FIG / "architecture.png", "Figure 1: TraceViz architecture and trust boundary.")
source()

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
    "Table 2: VTA v1.2 event catalogue used by every pack.",
)
source()

subtitle("III.3 Topic Packs: subjects as data")
para("A Topic Pack supplies an input schema, a deterministic input generator, initial state, builtins, reducers, reference "
     "programs and one independent oracle. Adding an algorithm on an existing structure is a program plus line notes; adding "
     "a subject is a pack plus, when the structure is new, one scene template. Table 3 lists the shipped packs. The systems "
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
    "Table 3: Shipped Topic Packs and oracle classes.",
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
    "Table 4: Pack state and oracle surfaces.",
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
figure(FIG / "fork-tree.png", "Figure 2: A run tree branch and prefix reuse.")
source()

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
figure(FIG / "welcome.png", "Figure 3: Minimal landing index: 8 packs, 25 programs, search and a quiet evidence line.", 5.2)
source()
figure(FIG / "concurrency.png", "Figure 4: Forkable concurrency with the step explanation, speed and motion controls.", 4.8)
source()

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
    "Table 20: Module responsibility and test evidence.",
)
source()

title("IV. RESULTS AND DISCUSSIONS")
subtitle("IV.1 Reference corpus validity")
para("Table 5 reports the current corpus. All 1,250 reference runs complete, replay to the declared final state and are "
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
    "Table 5: Reference-corpus validity (50 seeds per program).",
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
    "Table 7: Concurrency example on x=10, y=20.",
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
    "Table 8: Page-replacement example with three frames.",
)
source()
figure(FIG / "paging.png", "Figure 7: Page-replacement stage: frames, reference cursor, hits and faults.", 5.2)
source()

subtitle("IV.1.3 Case study: B+ tree split")
para("The B+ tree pack makes the structural transition visible rather than merely naming it. For the generated example "
     "keys 1,19,8,38,21,3,17,34,37,22 and insert value 18, the insert program visits the root and the correct leaf, inserts "
     "18, and the pack reducer splits a node and promotes 22. The final tree contains eight nodes and a new root; the oracle "
     "checks that leaves remain at one depth, separators are valid, every key is in the correct leaf and the visited path is "
     "a root-to-leaf chain. The search program on the same input visits [3, 0] and reports key 30; that path is also checked "
     "against the final tree.", indent=True)
figure(FIG / "os.png", "Figure 8: OS scheduling stage: Gantt chart, ready queue and process table.", 5.2)
source()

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
    "Table 6: Verification and performance observations.",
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
    "Table 9: Test and verification inventory.",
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
    "Table 10: Validation stages in contract order.",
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
    "Table 11: Hard limits enforced by the interpreter and validator.",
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
    "Table 12: Per-program reference metrics (50 seeds each).",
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
    "Table 13: Scheduling policies on the shipped example.",
)
source()

figure(FIG / "fork-popover.png", "Figure 9: A fork popover populated by the pack data-edit adapter.", 5.2)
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
    "Table 6b: Accuracy and parameter register. The last row is planned, not measured.",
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
figure(FIG / "present.png", "Figure 5: Present mode: the authoritative SVG and the Manim rails share one semantic clock.", 5.4)
source()

figure(FIG / "btree.png", "Figure 10: B+ tree insert: the visited path, key cells and split markers.", 5.2)
source()

subtitle("IV.5 Concept coverage")
para("Figure 6 summarises the program distribution. The systems packs are the main expansion over array-only visualisers: "
     "four scheduling policies, three paging policies, B+ tree search and insert, and three transaction schedules. The "
     "concurrency pack is the distinctive case. The learner can edit the schedule, remove a lock or fork the code; the oracle "
     "rebuilds the conflict graph, checks lock discipline and final values, and the scene reports whether the result is "
     "serializable. The lost-update program is a first-class trace rather than a slide.", indent=True)
figure(FIG / "coverage.png", "Figure 6: Program coverage by Topic Pack (25 programs).", 5.2)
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
     "sample size and analysis before collecting data. Table 21 lists the planned parameters; these are targets, not "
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
    "Table 21: Planned learner-study parameters (targets, not results).",
)
source()

subtitle("IV.9 What 100% does and does not mean")
para("The 100% in Table 5 is expected: the reference programs are shipped with the packs and the generated inputs are "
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
    "Table 22: Parameter summary. Corpus validity is not a learning effect.",
)
source()
para("The table is a compact register of every measured parameter used in the claims; the per-program breakdown is Table 12 "
     "and the accuracy definitions are Table 6b. A reader can therefore distinguish a validity result from a learning result "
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
    "Table 23: Claim register: what the evidence supports and what it does not.",
)
source()

title("V. CONCLUSIONS")
para("TraceViz treats a run as both the object of learning and the object of evidence. A deterministic interpreter emits "
     "typed events; independent Topic Pack oracles judge each branch; a run tree makes values, decisions and code forkable; "
     "and a content-addressed Cinema presenter renders the same semantic steps in Manim while keeping SVG authoritative. The "
     "reference corpus of eight packs and 25 programs is complete, replay-valid and oracle-accepted on 1,250 generated runs, "
     "and the validator, mutation and red-team suites provide adversarial evidence. The most distinctive contribution is the "
     "forkable concurrency schedule with an independent serializability oracle. The next step is a controlled learner study "
     "and an explicit prior-art comparison; the present paper establishes the architecture, the trust boundary and the "
     "reproducible reference evidence, not a learning effect.", indent=True)

title("VI. AUTHOR'S CONTRIBUTION")
for line in [
    "Conceptualization: Vijayendra Gaikwad, Prasoon Amol Bodke, Atharv Deepak Bodkhe, Pranav Girish Chaudhari and Daksh Nitin Chaukhande.",
    "Methodology: Vijayendra Gaikwad and Prasoon Amol Bodke.",
    "Investigation: Atharv Deepak Bodkhe, Pranav Girish Chaudhari and Daksh Nitin Chaukhande.",
    "Discussion of results: all authors.",
    "Writing – Original Draft: Prasoon Amol Bodke and Atharv Deepak Bodkhe.",
    "Writing – Review and Editing: all authors.",
    "Resources: Pranav Girish Chaudhari and Daksh Nitin Chaukhande.",
    "Supervision: Dr. Vijayendra Gaikwad.",
    "Approval of the final text: all authors.",
]:
    para(line, 9, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)

title("VII. ACKNOWLEDGMENTS")
para("The authors thank the Department of Computer Engineering, Vishwakarma Institute of Technology (VIT), Pune for institutional support. The implementation is open and runs offline; the Manim renderer is optional and the SVG workbench is the authoritative artifact.", 9)

title("VIII. REFERENCES")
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
title("APPENDIX A. TRACESCRIPT EXAMPLES")
para("A.1 Bubble sort", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in ["for end from n-1 down to 1 do", "  for i from 0 to end-1 do", "    if compare(i, i+1) > 0 then", "      swap(i, i+1)", "    end", "  end", "end"]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.2)
    run_style(p.add_run(line), 8.5)
para("", after=2)
para("A.2 Two-phase locking schedule", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in ["begin(1)", "begin(2)", "focus(1)", "lock(0)", "let a = read_var(0)", "write_var(0, a+1)", "unlock(0)", "commit(1)", "focus(2)", "lock(1)", "let b = read_var(1)", "lock(0)", "let c = read_var(0)", "write_var(0, c+1)", "unlock(0)", "unlock(1)", "commit(2)"]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.2)
    run_style(p.add_run(line), 8.5)
para("", after=2)
para("A.3 Lost update schedule", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in ["begin(1)", "begin(2)", "focus(1)", "let a = read_var(0)", "focus(2)", "let b = read_var(0)", "focus(1)", "write_var(0, a+1)", "commit(1)", "focus(2)", "write_var(0, b+1)", "commit(2)"]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.2)
    run_style(p.add_run(line), 8.5)

para("A.4 BFS", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in ["enqueue(start)", "let v = dequeue()", "while v != null do", "  visit(v)", "  for u in neighbors(v) do", "    if discover(v, u) then", "      enqueue(u)", "    end", "  end", "  v = dequeue()", "end"]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.2)
    run_style(p.add_run(line), 8.5)
para("", after=2)
para("A.5 B+ tree insert", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in ["let node = root()", "let descending = 1", "while descending == 1 do", "  visit_node(node)", "  if is_leaf(node) == 1 then", "    descending = 0", "  else", "    let i = 0", "    while i < key_count(node) do", "      compare_key(node, i, insert_value())", "      i = i + 1", "    end", "    node = child_for(node, insert_value())", "  end", "end", "insert_key(node, insert_value())"]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.2)
    run_style(p.add_run(line), 8.5)
para("", after=2)
para("A.6 LRU page replacement", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in ["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_lru()", "    load(frame, page_at(i))", "  end", "end"]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.2)
    run_style(p.add_run(line), 8.5)

title("APPENDIX B. METRIC DEFINITIONS")
para("Replay validity = runs whose events replay to the declared final state / runs. Oracle acceptance = runs accepted by the "
     "pack oracle / runs. Fork equivalence = data forks equal to a fresh run on the edited input / data forks. Divergence "
     "accuracy = firstDivergence equals the first re-executed difference / divergent pairs. Label precision = labels that do "
     "not claim more than the validation and oracle evidence / labels. These are the quantities reported in Table 5 and "
     "Table 6; learner gain is not among them.", indent=True)
para("Reproduction: node --import tsx/esm scripts/metrics.ts writes metrics-results.json; corepack pnpm test runs the "
     "TypeScript suites; python -m pytest -q renderer/tests runs the renderer suites. The metrics script uses 50 seeds per "
     "program and reports completion, replay and oracle acceptance separately.", indent=True)

title("APPENDIX C. ADDING A TOPIC PACK")
for line in [
    "1. Define the input schema and a deterministic generateInput(seed).",
    "2. Define initState and the reducer that owns the pack state.",
    "3. Add builtins that emit existing VTA events; use pure queries for control values.",
    "4. Write one independent oracle; it must not import src/lang.",
    "5. Add the reference programs and digit-free line notes.",
    "6. Add a scene adapter and, only if the structure is new, a template.",
    "7. Add pack contract, wrong-program, mutation and renderer tests.",
]:
    para(line, 9, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)

title("APPENDIX D. GLOSSARY")
for term, definition in [
    ("VTA", "Verified Trace Archive: the typed event and run contract."),
    ("Topic Pack", "A subject as data: input, state, builtins, reducers, oracle and programs."),
    ("Oracle", "An independent judge of a completed run; it never imports the interpreter."),
    ("Trust label", "One truthful statement of the evidence behind a displayed run."),
    ("Run tree", "A trunk plus forked runs, each with parent, edit and prefix."),
    ("Checkpoint", "A replay state at a known event boundary, used to resume a branch."),
    ("Divergence", "The first event where two runs differ in type or payload."),
    ("SceneView", "A normalized presentation model derived from a replay state."),
    ("Recipe", "The event-to-animation entry in the single animation table."),
    ("CinemaScript", "A data-only render script built from a validated run."),
    ("Segment", "The cache unit: a state prefix plus up to ten events or five seconds."),
    ("Serializability", "Whether a concurrent schedule has the same effect as some serial order."),
]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(1)
    run_style(p.add_run(term + ": "), 9, True)
    run_style(p.add_run(definition), 9)

title("APPENDIX E. TRACE EXCERPT")
para("The following is a compact excerpt from the lost-update trace at x=10, y=20. Each event is JSON-safe; the browser "
     "renders the scene from the replay, not from this text.", indent=True)
for line in [
    '{"seq":0,"type":"checkpoint","payload":{"snapshot_id":"begin:1"}}',
    '{"seq":1,"type":"checkpoint","payload":{"snapshot_id":"begin:2"}}',
    '{"seq":2,"type":"read","payload":{"index":0,"value":10}}',
    '{"seq":3,"type":"read","payload":{"index":0,"value":10}}',
    '{"seq":4,"type":"write","payload":{"index":0,"old_value":10,"new_value":11}}',
    '{"seq":5,"type":"visit","payload":{"node":1}}',
    '{"seq":6,"type":"write","payload":{"index":0,"old_value":11,"new_value":11}}',
    '{"seq":7,"type":"visit","payload":{"node":2}}',
]:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = Inches(0.15)
    run_style(p.add_run(line), 7.8)

title("APPENDIX F. PACK TEST MATRIX")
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
    "Table 15: Pack-level test coverage. n/a means no hand-written wrong-program fixture yet; the mutation sweep still runs.",
)
source()

title("APPENDIX G. WORKED PACK CONTRACT: CONCURRENCY")
para("G.1 Input and state", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
para("Input: { x: integer, y: integer }. State: variables [x,y]; active transaction id or null; transactions with status, "
     "reads, writes and held locks; lock owners per variable; the schedule as an ordered list of operations; and the derived "
     "conflict list. The state is plain JSON and replay is the source of truth.", indent=True)
table(
    ["Builtin", "Event", "Reducer responsibility"],
    [
        ["begin(txn)", "checkpoint begin:<id>", "create transaction, set active, record begin"],
        ["focus(txn)", "checkpoint focus:<id>", "switch active transaction"],
        ["lock(var)", "enqueue {value: var}", "acquire if free; record lock"],
        ["unlock(var)", "dequeue {value: var}", "release if owned; record unlock"],
        ["read_var(var)", "read {index: var, value}", "record read for active transaction"],
        ["write_var(var, v)", "write {index, old, new}", "update variable; record write; rebuild conflicts"],
        ["commit(txn)", "visit {node: txn}", "commit, release locks, record commit"],
    ],
    [1.25, 1.7, 2.55], 8,
    "Table 16: Concurrency builtins and replay responsibilities.",
)
source()
para("G.2 Oracle algorithm", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
for line in [
    "1. Parse the schedule from final_state.",
    "2. Check exact begin/commit counts, read/write transaction order and lock/unlock shape.",
    "3. Replay variables and locks; reject a read/write without its intended lock (2PL).",
    "4. Build conflict edges: for each earlier/later pair on the same variable, add an edge when either is a write.",
    "5. Detect a cycle; compare the result with the program class.",
    "6. Compare final variables and commit statuses; accept only when all conditions hold.",
]:
    para(line, 9, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
para("G.3 Why this pack is the unique case", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
para("The object the learner edits is not a number in an array; it is the interleaving itself. Removing a lock changes the "
     "conflict graph, the final value and the serializability verdict. The same schedule is drawn as transaction rows in SVG "
     "and as a semantic-step Manim film; the prefix cache can reuse everything before the edited operation. The trace, the "
     "oracle and the presenter remain separate, so a learner can be wrong without the animation being wrong.", indent=True)

title("APPENDIX H. REFERENCE PROGRAM LISTINGS")
para("H.1 Merge sort", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["def merge(lo, mid, hi)", "  let i = lo", "  let j = mid + 1", "  while i <= mid and j <= hi do", "    if compare(i, j) <= 0 then", "      i = i + 1", "    else", "      let k = j", "      while k > i do", "        swap(k-1, k)", "        k = k - 1", "      end", "      i = i + 1", "      mid = mid + 1", "      j = j + 1", "    end", "  end", "end", "def mergeSort(lo, hi)", "  if lo < hi then", "    let mid = (lo + hi) / 2", "    mergeSort(lo, mid)", "    mergeSort(mid+1, hi)", "    merge(lo, mid, hi)", "  end", "end", "mergeSort(0, n-1)"])
para("H.2 Linked-list reversal", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["let prev = null", "let cur = head()", "while cur != null do", "  let nxt = next(cur)", "  setNext(cur, prev)", "  prev = cur", "  cur = nxt", "end", "setHead(prev)"])
para("H.3 Round Robin", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["while done_count() < count() do", "  if current_pid() == null and ready_count() == 0 then", "    idle_to_next()", "  end", "  if current_pid() == null and ready_count() > 0 then", "    dispatch()", "  end", "  if current_pid() != null then", "    if remaining() == 1 then", "      tick()", "      finish()", "    else", "      if quantum_left() == 1 then", "        tick()", "        preempt()", "      else", "        tick()", "      end", "    end", "  end", "end"])
para("H.4 LRU page replacement", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_lru()", "    load(frame, page_at(i))", "  end", "end"])
para("H.5 B+ tree insert", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["let node = root()", "let descending = 1", "while descending == 1 do", "  visit_node(node)", "  if is_leaf(node) == 1 then", "    descending = 0", "  else", "    let i = 0", "    while i < key_count(node) do", "      compare_key(node, i, insert_value())", "      i = i + 1", "    end", "    node = child_for(node, insert_value())", "  end", "end", "insert_key(node, insert_value())"])
para("H.6 BFS", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["enqueue(start)", "let v = dequeue()", "while v != null do", "  visit(v)", "  for u in neighbors(v) do", "    if discover(v, u) then", "      enqueue(u)", "    end", "  end", "  v = dequeue()", "end"])

title("APPENDIX I. RELATED-WORK MATRIX")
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
    "Table 17: Related-work matrix and the role of each source.",
)
source()

title("APPENDIX J. PACK EVENT MAP")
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
    "Table 18: Pack-to-event map; pure queries emit no event.",
)
source()

title("APPENDIX K. TRACE SCHEMA EXAMPLE")
para("The following fragment shows the run fields that make replay and evidence possible. The event list is truncated; a real "
     "trace carries every step.", indent=True)
code(['{', '  "id": "sha256:…",', '  "algo": "txn_lost_update",', '  "input": {"x": 10, "y": 20},', '  "overrides": [],', '  "events": [', '    {"seq":0,"event_id":"ev_0000","type":"checkpoint","payload":{"snapshot_id":"begin:1"}},', '    {"seq":1,"event_id":"ev_0001","type":"checkpoint","payload":{"snapshot_id":"begin:2"}},', '    {"seq":2,"event_id":"ev_0002","type":"read","payload":{"index":0,"value":10}},', '    {"seq":3,"event_id":"ev_0003","type":"read","payload":{"index":0,"value":10}}', '  ],', '  "initial_state": {"variables": [10, 20], "…": "…"},', '  "final_state": {"variables": [11, 20], "…": "…"},', '  "status": "completed",', '  "summary": {"event_count": 8, "steps": 8}', '}'])

title("APPENDIX L. ADDITIONAL PROGRAM LISTINGS")
para("L.1 Insertion sort", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 1 to n-1 do", "  let j = i", "  while j > 0 and compare(j-1, j) > 0 do", "    swap(j-1, j)", "    j = j - 1", "  end", "end"])
para("L.2 Selection sort", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to n-1 do", "  let m = i", "  for j from i+1 to n-1 do", "    if compare(j, m) < 0 then", "      m = j", "    end", "  end", "  if m != i then", "    swap(i, m)", "  end", "end"])
para("L.3 Linked-list insert", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["let cur = head()", "for k from 1 to index-1 do", "  cur = next(cur)", "end", "let node = newNode(value)", "setNext(node, next(cur))", "setNext(cur, node)"])
para("L.4 Stack push/pop", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to n-1 do", "  push(arr[i])", "end", "while size() > 0 do", "  pop()", "end"])
para("L.5 FIFO page replacement", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_fifo()", "    load(frame, page_at(i))", "  end", "end"])
para("L.6 Serial transactions", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["begin(1)", "focus(1)", "let a = read_var(0)", "write_var(0, a+1)", "commit(1)", "begin(2)", "focus(2)", "let b = read_var(0)", "write_var(0, b+1)", "commit(2)"])

para("L.7 Quick sort", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["def partition(lo, hi)", "  let pivot = hi", "  let i = lo", "  for j from lo to hi-1 do", "    if compare(j, pivot) < 0 then", "      swap(i, j)", "      i = i + 1", "    end", "  end", "  swap(i, hi)", "  return i", "end", "def quick(lo, hi)", "  if lo < hi then", "    let p = partition(lo, hi)", "    quick(lo, p-1)", "    quick(p+1, hi)", "  end", "end", "quick(0, n-1)"])
para("L.8 Graph DFS", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["push(start)", "let v = pop()", "while v != null do", "  visit(v)", "  for u in neighbors(v) do", "    if discover(v, u) then", "      push(u)", "    end", "  end", "  v = pop()", "end"])
para("L.9 FCFS", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["while done_count() < count() do", "  if current_pid() == null and ready_count() == 0 then", "    idle_to_next()", "  end", "  if current_pid() == null and ready_count() > 0 then", "    dispatch()", "  end", "  if current_pid() != null then", "    if remaining() == 1 then", "      tick()", "      finish()", "    else", "      tick()", "    end", "  end", "end"])
para("L.10 Priority Scheduling", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["while done_count() < count() do", "  if current_pid() == null and ready_count() == 0 then", "    idle_to_next()", "  end", "  if current_pid() == null and ready_count() > 0 then", "    pick_priority()", "    dispatch()", "  end", "  if current_pid() != null then", "    if remaining() == 1 then", "      tick()", "      finish()", "    else", "      tick()", "    end", "  end", "end"])
para("L.11 FIFO page replacement", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["for i from 0 to ref_count()-1 do", "  let hit = access(i)", "  if hit == 0 then", "    fault()", "    let frame = victim_fifo()", "    load(frame, page_at(i))", "  end", "end"])
para("L.12 Two-phase locking", 9, True, align=WD_ALIGN_PARAGRAPH.LEFT, after=2)
code(["begin(1)", "begin(2)", "focus(1)", "lock(0)", "let a = read_var(0)", "write_var(0, a+1)", "unlock(0)", "commit(1)", "focus(2)", "lock(1)", "let b = read_var(1)", "lock(0)", "let c = read_var(0)", "write_var(0, c+1)", "unlock(0)", "unlock(1)", "commit(2)"])

title("APPENDIX M. REPRODUCIBILITY ARTIFACTS")
figure(FIG / "cinema.png", "Figure 11: Cinema view: both transaction rails play the same semantic clock.", 3.35)
source()
table(
    ["Artifact", "Command / file"],
    [
        ["Reference metrics", "npm run metrics"],
        ["TypeScript suites", "corepack pnpm test"],
        ["Renderer suites", "python -m pytest -q renderer/tests"],
        ["Screenshots", "npm run shoot"],
        ["JETIA manuscript", "python scripts/make_jetia_long.py"],
        ["IEEE manuscript", "python scripts/make_ieee_long.py"],
        ["Metrics data", "metrics-results.json"],
        ["Trace schema", "docs/vta-spec.md"],
    ],
    [1.35, 3.2], 7.8,
    "Table 24: Reproduction commands and artifacts.",
)
source()

title("APPENDIX N. SUBMISSION CHECKLIST")
for line in [
    "Replace author names, order, affiliation, ORCID links and emails.",
    "Fill accepted and published dates in the front matter.",
    "Confirm the venue's page limit and double-blind policy.",
    "Verify every citation identifier and DOI in docs/research/papers.md.",
    "Re-run npm run metrics and record the seed count and date.",
    "Re-run npm run test and python -m pytest -q renderer/tests.",
    "Re-run npm run shoot and replace any stale UI screenshot.",
    "Check that Table 5 and the abstract use the same corpus numbers.",
    "Keep the learner-study claim marked as planned, not measured.",
    "Export the final DOCX to PDF from Word or LibreOffice.",
]:
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2)
    run_style(p.add_run(line), 8.5)
para("The manuscript is designed to be auditable: a reader can follow the trace from the program to the event list, from "
     "the event list to the replay, from the replay to the oracle, and from the replayed state to the SVG stage and the "
     "Cinema film. The checklist above is the minimum before that chain is presented as a submission.", indent=True)

doc.save(OUT / "TraceViz_IEEE_Appendix_Manuscript.docx")
print("wrote", OUT / "TraceViz_IEEE_Appendix_Manuscript.docx")
