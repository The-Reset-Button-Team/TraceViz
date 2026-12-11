"""Build the JETIA-format TraceViz manuscript (DOCX).

Run: python scripts/make_manuscript.py
Output: docs/manuscript/TraceViz_JETIA_Short_Manuscript.docx
"""
from __future__ import annotations

from pathlib import Path
from docx import Document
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
section.page_width = Inches(8.27)
section.page_height = Inches(11.69)
section.left_margin = Inches(0.8)
section.right_margin = Inches(0.8)
section.top_margin = Inches(0.75)
section.bottom_margin = Inches(0.8)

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


def caption(text):
    p = para(text, 8, False, True, WD_ALIGN_PARAGRAPH.CENTER, 2, MUTED)
    p.paragraph_format.keep_with_next = True


def source(text="Source: Authors, (2026)."):
    para(text, 8, False, False, WD_ALIGN_PARAGRAPH.CENTER, 8, MUTED)


def figure(path, cap, width=5.5):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(str(path), width=Inches(width))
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
                row.cells[i].width = Inches(w)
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
para("TRACEVIZ: FORKABLE, ORACLE-VERIFIED EXECUTION TRACES WITH CONTENT-ADDRESSED MANIM CINEMA FOR SYSTEMS EDUCATION",
     14, True, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para("Dr. Vijayendra Gaikwad*1, Prasoon Amol Bodke1, Atharv Deepak Bodkhe1, Pranav Girish Chaudhari1 and Daksh Nitin Chaukhande1",
     10, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
para("1 Department of Computer Engineering, Vishwakarma Institute of Technology (VIT), Pune, Maharashtra, India",
     8.5, align=WD_ALIGN_PARAGRAPH.CENTER, after=1, color=MUTED)
para("* Corresponding author: Dr. Vijayendra Gaikwad.",
     8, align=WD_ALIGN_PARAGRAPH.CENTER, after=6, color=MUTED)

front = doc.add_table(rows=2, cols=2)
front.autofit = False
front.columns[0].width = Inches(1.7)
front.columns[1].width = Inches(4.9)
left = front.cell(0, 0)
left.text = ""
run_style(left.paragraphs[0].add_run("ARTICLE INFO"), 8, True)
for line in ["Article History", "Received: December 10, 2026", "Accepted: [date]", "Published: [date]", "",
             "Keywords:", "Verified visualization,", "execution traces,", "algorithm education,", "topic packs,", "Manim."]:
    p = left.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    run_style(p.add_run(line), 7.5, line in {"Article History", "Keywords:"})
right = front.cell(0, 1)
right.text = ""
run_style(right.paragraphs[0].add_run("ABSTRACT"), 8, True)
abstract = ("Process-based topics such as B+ tree insertion, CPU scheduling, page replacement and transaction isolation "
            "are difficult because correctness depends on intermediate states, not only the final answer. Existing visualisers "
            "replay a fixed trace, generated animations can be semantically wrong, and concurrency is usually a static schedule. "
            "We present TraceViz, a browser-first workbench that treats the execution trace as the unit of interaction and "
            "evidence. A deterministic TraceScript interpreter emits typed events; independent Topic Pack oracles validate each "
            "run; a fork engine branches by changing a value, a decision or the code; and one replayed state feeds an "
            "authoritative SVG stage and a content-addressed Manim film. We ship eight Topic Packs and 25 programs, including OS "
            "scheduling, page replacement, B+ tree and concurrency. On 1,250 reference runs, completion, replay validity and "
            "oracle acceptance are 100%. The distinctive contribution is a forkable transaction schedule judged by a "
            "serializability oracle and co-rendered as SVG and video. Learner effects and a formal prior-art claim remain future "
            "work.")
p = right.add_paragraph()
p.paragraph_format.space_after = Pt(0)
run_style(p.add_run(abstract), 8.5)
front.cell(1, 0).text = ""
front.cell(1, 1).text = ""
para("", after=2)
para("Copyright ©2026 by authors and Galileo Institute of Technology and Education of the Amazon (ITEGAM). This work is licensed under the Creative Commons Attribution International License (CC BY 4.0).",
     7.5, align=WD_ALIGN_PARAGRAPH.CENTER, color=MUTED, after=8)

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

subtitle("III.3 Topic Packs: subjects as data")
para("A Topic Pack supplies an input schema, a deterministic input generator, initial state, builtins, reducers, reference "
     "programs and one independent oracle. Adding an algorithm on an existing structure is a program plus line notes; adding "
     "a subject is a pack plus, when the structure is new, one scene template. Table 2 lists the shipped packs. The systems "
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
    "Table 2: Shipped Topic Packs and oracle classes.",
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
title("IV. RESULTS AND DISCUSSIONS")
subtitle("IV.1 Reference corpus validity")
para("Table 3 reports the current corpus. All 1,250 reference runs complete, replay to the declared final state and are "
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
    "Table 3: Reference-corpus validity (50 seeds per program).",
)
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
    "Table 4: Verification and performance observations.",
)
source()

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
doc.save(OUT / "TraceViz_JETIA_Short_Manuscript.docx")
print("wrote", OUT / "TraceViz_JETIA_Short_Manuscript.docx")
