"""Build the compact 8-page IEEE TraceViz manuscript (DOCX).

Run: python scripts/make_ieee8.py
Output: docs/manuscript/TraceViz_IEEE_Manuscript.docx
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


def caption(text):
    p = para(text, 8, False, True, WD_ALIGN_PARAGRAPH.CENTER, 2, MUTED)
    p.paragraph_format.keep_with_next = True


def source(text="Source: Authors, (2026)."):
    para(text, 8, False, False, WD_ALIGN_PARAGRAPH.CENTER, 6, MUTED)


def figure(path, cap, width=3.35):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(str(path), width=Inches(min(width, 3.35)))
    caption(cap)


def table(headers, rows, widths=None, cap=None):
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
        run_style(p.add_run(h), 8.0, False)
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            run_style(p.add_run(str(val)), 8.0)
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
     10, False, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=8)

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
para("Process-based topics in computer science are hard because the answer is a sequence of states. A student may "
     "memorise that a B+ tree splits when a node overflows, yet still be unable to say which key moved upward, at which "
     "step the tree stopped being a search tree, or why two transactions produced a lost update. Textbooks show the before "
     "and after, not the transition that connects them. Program visualisers help, but most replay a single fixed trace: the "
     "learner can watch, but cannot change the world and ask what would have happened.", indent=True)
para("The problem has three parts. First, a visualisation is only as trustworthy as the execution that produced it. Large "
     "language models can generate attractive Manim code, but can also generate a semantically wrong animation; the result "
     "looks polished while the split, schedule or trace is wrong. Second, passive watching does not reliably produce durable "
     "learning. Third, most tools are specialised: arrays, graphs and linked lists are common, while B+ trees, CPU "
     "scheduling, page replacement and transaction isolation usually require separate demonstrators.")
para("TraceViz asks what happens if the learner can change the run itself while the evidence stays independent of the code "
     "that produced it. Five decisions follow. (i) A small deterministic TraceScript interpreter emits typed events; learner "
     "code is data and is never evaluated as host code. (ii) Independent Topic Pack oracles judge the result; the "
     "interpreter never grades itself. (iii) A run tree lets the learner fork a value, a decision or the code, with a visible "
     "divergence and a truthful label. (iv) One replayed state drives an authoritative SVG workbench and an optional Manim "
     "film, with content-addressed segments so a fork reuses the prefix. (v) Complex systems are data packs, not new "
     "engines: OS scheduling, page replacement, B+ tree and concurrency share the same trace, fork and rendering path as "
     "arrays and graphs.")
para("The contributions are: (C1) a trace-first contract with an interpreter/oracle trust boundary and per-run trust "
     "labels; (C2) eight Topic Packs and 25 programs, including four systems topics; (C3) a fork engine with data, decision "
     "and code branches, checkpoints and prefix reuse; (C4) a content-addressed Cinema pipeline that presents the trace in "
     "Manim while keeping SVG authoritative; and (C5) a forkable concurrency schedule with an independent conflict-graph and "
     "final-value oracle. Section II reviews the evidence chain, Section III describes the architecture, Section IV reports "
     "the reference evaluation, and Section V states the limits.")

# ---------------------------------------------------------------- II
title("Literature Review")
para("A notional machine is an explicit model of how a program executes [23]. TraceViz makes that model concrete as a "
     "sequence of typed events. The interpreter exposes a resumable state boundary, so a run can be paused, serialised and "
     "resumed without re-executing the learner's program. Replay is the evidence: if the declared final state cannot be "
     "reconstructed from the event list, the run is not accepted. This is the same discipline used by trace-based debuggers "
     "and Python Tutor [24], extended with independent oracles and forking.", indent=True)
para("Visualisation research is clear that use matters more than content. Hundhausen et al. found that how students engage "
     "with a visualisation dominates the medium itself [13]; Naps et al. placed passive viewing at the bottom of an "
     "engagement ladder [14]; Byrne et al. showed that prediction improves animation outcomes [15]; and Tversky et al. "
     "argued that animation must be congruent with the mental model [16]. Sorva et al. reviewed program visualisation and "
     "called for learner-directed simulation [17], [18]; Nelson et al. put comprehension before writing [19]; Chi and Wylie "
     "frame the active and constructive modes that forking enables [20]. TraceViz follows this line: the learner must change "
     "a value, flip a decision or break the code, not only press play.")
para("Recent generation systems make the opposite trade. TheoremExplainAgent [1], Code2Video [2] and LLM2Manim [5] produce "
     "long Manim explanations, but a planner/coder/critic loop does not prove that the execution is correct. EduVisBench "
     "[3], SGA [4] and EE-Eval [7] evaluate layout or pedagogy, not the algorithm. Program-aided and faithful reasoning "
     "systems [8], [9] use execution as a reasoning aid, while CRUXEval [10] and REval [11] show that execution reasoning "
     "remains difficult even for strong models. The closest product analogue, Python Tutor [24], is a read-only trace; "
     "Whyline [22] answers why/why-not questions but does not branch the program; ALGOGEN [26] separates trace generation "
     "from rendering but does not expose the trace as a forkable object.")
table(
    ["System", "Verifies execution", "Learner can fork", "Systems topics"],
    [
        ["Python Tutor [24]", "replay only", "no", "arrays, graphs"],
        ["Whyline [22]", "runtime questions", "no", "general programs"],
        ["TheoremExplainAgent [1]", "no", "no", "math"],
        ["Code2Video [2]", "no", "no", "general"],
        ["ALGOGEN [26]", "trace/render split", "no", "algorithms"],
        ["TraceViz", "oracle + replay", "value, decision, code", "8 packs incl. OS, DBMS"],
    ],
    [1.1, 0.9, 1.0, 1.0],
    "Table 1: What the closest systems verify and what the learner can change.",
)
source()
para("Two evaluation literatures leave the same gap. SGA checks whether a generated diagram satisfies symbolic layout "
     "constraints, and EduVisBench scores pedagogical visualization quality; both can reject a bad picture without deciding "
     "whether the algorithm ran correctly. REval and CRUXEval ask whether a model can predict runtime behaviour, but the "
     "answer is text, not a replayable run. TraceViz treats the run as the shared object: the oracle judges the run, the "
     "fork engine edits the run, and both renderers consume the run. That is why a systems topic can be added as data rather "
     "than as another bespoke animation.", indent=True)
para("The gap is therefore not another animation. It is the missing chain from execution to independent verdict to "
     "learner-controlled branch to presentation. TraceViz calls this chain the evidence chain and makes each link explicit. "
     "The novelty claim is narrow: a transaction schedule is forked, judged by an independent serializability oracle and "
     "co-rendered as SVG and Manim, with the same mechanism covering arrays, linked lists, stacks, graphs, scheduling, "
     "paging and B+ trees. No surveyed system combines these four properties.")
para("The evaluation asks four questions. RQ1: does every shipped program produce a complete, replay-valid and "
     "oracle-accepted reference run? RQ2: does the fork path preserve equivalence and report divergence at the correct "
     "step? RQ3: do corrupted traces get rejected? RQ4: does the same semantic step drive both renderers? The measures are "
     "reported separately because a single accuracy number would hide which link failed.")

# ---------------------------------------------------------------- III
title("Methodology")
subtitle("III.1 Architecture and trust boundary")
para("The interpreter (src/lang) runs programs; the validator and independent oracles (src/vta) judge them; the fork engine "
     "(src/fork) stores the run tree; the renderer (src/render) consumes runs and stateAt only; Cinema (src/cinema) turns "
     "segments into video. Oracles share no code with the interpreter. A failed validation is never fixed by editing the "
     "trace. The renderer never computes algorithm state and never imports the interpreter, fork engine or learning layer. "
     "This separation is enforced by imports, tests and the project's architecture lint.", indent=True)
para("Learner code is data. The parser and interpreter are the project's own; there is no eval, Function, dynamic import or "
     "host access. Step, event, call-depth, array, graph and list limits are hard. Every entity has a stable ID used as the "
     "React key; arrows attach to IDs, never coordinates. Event type to animation recipe lives in one table, so a new "
     "algorithm on an existing structure adds a simulator, not drawing code.")

subtitle("III.2 TraceScript and the VTA contract")
para("TraceScript has integers, booleans, null, opaque node references, functions, recursion, arrays, conditionals and "
     "bounded loops. A run is a typed event sequence with a canonical JSON hash. The contract fixes the event vocabulary so "
     "that every consumer sees the same semantics. Table 2 lists the classes used by the shipped packs.")
table(
    ["Event class", "Examples", "Purpose"],
    [
        ["array", "compare, swap, read, write, mark_sorted", "sorting and searching"],
        ["graph", "enqueue, dequeue, visit, discover", "BFS and DFS"],
        ["structure", "alloc, set_next, set_head, push, pop", "linked list, stack, queue"],
        ["systems", "tick, dispatch, fault, load, checkpoint", "scheduling, paging, transactions"],
        ["evidence", "probe, found, not_found, compare_key", "oracle evidence"],
    ],
    [0.9, 1.7, 1.3],
    "Table 2: VTA event classes used by the shipped Topic Packs.",
)
source()
para("The validator checks schema, canonical hash, source references and replay. The pack oracle is applied only after "
     "replay succeeds. A run is labelled Reference, Passes checks (N inputs), Fails: reason @ step k, Error, or Stopped: "
     "step limit. Labels are monotone: a branch can move from Reference to Fails, never the other way.")
table(
    ["Stage", "What is checked"],
    [
        ["Schema", "run shape, event types, payload keys and types"],
        ["Sequence", "contiguous seq, event_id, counts, canonical run id"],
        ["Replay", "every event reduces the state; final state matches"],
        ["Invariants", "pack-specific structural and order checks"],
        ["Postconditions", "pack oracle on the completed run"],
        ["Limits", "steps, events, call depth, array/graph/list sizes"],
    ],
    [0.95, 1.75],
    "Table 3: Validation stages in contract order.",
)
source()
table(
    ["Limit", "Value"],
    [
        ["Steps per run", "200,000"],
        ["Events per run", "5,000"],
        ["Call depth", "64"],
        ["Array elements", "32"],
        ["Graph nodes / edges", "24 / 80"],
        ["Linked-list nodes", "32"],
    ],
    [1.5, 1.0],
    "Table 4: Hard limits enforced by the interpreter and validator.",
)
source()

subtitle("III.3 Topic Packs: subjects as data")
para("A Topic Pack is data plus one independent oracle. It supplies the initial state, builtins, reducers, programs, "
     "narration and data-edit adapter. The same engine therefore supports eight subjects without a per-subject renderer. "
     "Table 5 lists the shipped packs and the property each oracle checks.")
table(
    ["Pack", "Programs", "Independent oracle"],
    [
        ["Arrays", "bubble, insertion, selection, merge, quick, binary search", "sortedness and search result"],
        ["Linked list", "traversal, reversal, insert", "reachable list and head"],
        ["Stack / queue", "stack, queue, bracket check", "LIFO/FIFO order"],
        ["Graph", "BFS, DFS", "reachability and visit order"],
        ["OS scheduling", "FCFS, SJF, RR, priority", "completion, waiting and turnaround"],
        ["Page replacement", "FIFO, LRU, optimal", "hit/fault sequence and frames"],
        ["B+ tree", "search, insert", "search-tree order and split legality"],
        ["Concurrency", "serial, 2PL, lost update", "serializability and final values"],
    ],
    [0.85, 1.45, 1.4],
    "Table 5: Shipped Topic Packs and oracle classes.",
)
source()

table(
    ["Pack", "Primary state", "Oracle surface"],
    [
        ["Arrays", "array, target, low/high, found", "sortedness, target position"],
        ["Linked list", "nodes, head, next links", "reachability, acyclicity, order"],
        ["Stack / queue", "stack or queue contents", "LIFO/FIFO sequence"],
        ["Graph", "visited, queue/stack, edges", "reachability, traversal order"],
        ["Scheduling", "ready queue, current pid, remaining", "completion, waiting, turnaround"],
        ["Paging", "frames, reference cursor", "hit/fault sequence, final frames"],
        ["B+ tree", "nodes, keys, children, root", "separator order, leaf depth, splits"],
        ["Concurrency", "transactions, locks, variables", "serializability, final values"],
    ],
    [0.9, 1.5, 1.45],
    "Table 6: Pack state and oracle surfaces.",
)
source()

para("The concurrency pack is a useful contract example because it stresses every layer. The input is an initial x and y; "
     "the builtins begin, focus, lock, unlock, read_var, write_var and commit emit checkpoint/read/write events; the reducer "
     "tracks transaction focus, lock ownership and variable values; and the oracle reconstructs the schedule and conflict "
     "graph. The same pack supplies serial, two-phase-locking and lost-update programs. No renderer code knows what a lock "
     "is: the template receives a schedule, a conflict graph and a set of variables.", indent=True)

subtitle("III.4 Forking a run")
para("A data fork changes one input value. For arrays, the engine reuses the prefix to the nearest checkpoint; non-array "
     "packs use their adapter and replay the edited input as a fresh branch. A decision fork overrides the result of one "
     "builtin call, so only events at or after that call can change. A code fork restarts at step zero with edited source. "
     "The first divergence is the first event whose type or payload differs; the timeline marks it and the inspector exposes "
     "the parent, the edit and the label. Decision forks are available on comparisons, SJF ready-queue choice and page-"
     "replacement victim selection, in addition to data forks on every pack.")

subtitle("III.5 Cinema and interface")
para("Cinema is downstream of the trace. The segment planner cuts the run at semantic boundaries and keys each segment by "
     "the trace hash, edit, renderer version and narration hash. A fork that shares the prefix reuses the earlier segments. "
     "The workbench keeps the SVG stage authoritative; the Manim film is an optional presentation of the same steps. The "
     "interface separates playback speed from motion speed, and each step exposes what happened, why it matters and what "
     "comes next. The LLM is optional: the app runs offline, and the LLM may only phrase text derived from the trace.")

subtitle("III.6 Experimental setup")
para("The reference corpus is generated by npm run metrics: 50 seeds per program, with the same packs and validator used by "
     "the app. The script records completion, replay validity, oracle acceptance, event count and validator time. The test "
     "inventory is the TypeScript suite, the Python renderer suite, the fork suite, the red-team attacks and the mutation "
     "suite. The renderer test compares the semantic step consumed by SVG and Manim. All measurements are local and "
     "single-machine; they are evidence about the artifact, not about learners.")

# ---------------------------------------------------------------- IV
title("Results and Discussion")
para("Table 7 reports the reference corpus. All 1,250 runs completed, replayed and were accepted by their pack oracle. "
     "The result is expected if the interpreter and oracle agree, but it is not vacuous: the validator corruption tests "
     "show that the checker rejects traces that are deliberately damaged, and the red-team suite attacks the trust labels "
     "and fork equivalence.", indent=True)
table(
    ["Pack", "Programs", "Runs", "Complete", "Replay", "Oracle"],
    [
        ["Arrays", "8", "400", "100%", "100%", "100%"],
        ["Linked list", "3", "150", "100%", "100%", "100%"],
        ["Stack / queue", "3", "150", "100%", "100%", "100%"],
        ["Graph", "2", "100", "100%", "100%", "100%"],
        ["OS scheduling", "4", "200", "100%", "100%", "100%"],
        ["Page replacement", "3", "150", "100%", "100%", "100%"],
        ["B+ tree", "2", "100", "100%", "100%", "100%"],
        ["Concurrency", "3", "150", "100%", "100%", "100%"],
    ],
    [0.95, 0.65, 0.55, 0.7, 0.6, 0.6],
    "Table 7: Reference-corpus validity, 50 seeds per program.",
)
source()
para("Accuracy is reported as separate quantities. Replay accuracy is the fraction of reference runs whose declared final "
     "state is reconstructed from events. Oracle accuracy is the fraction accepted by the independent pack oracle. Fork "
     "equivalence is the fraction of data and decision forks whose unchanged prefix is event-identical. Divergence accuracy "
     "is the fraction where the reported first divergence matches the first differing event. Label precision is the "
     "fraction of displayed labels that match the validator verdict. Table 8 records the values and scope.")
table(
    ["Measure", "Definition", "Result"],
    [
        ["Replay accuracy", "final state equals replay", "100% (1,250/1,250)"],
        ["Oracle accuracy", "pack oracle accepts run", "100% (1,250/1,250)"],
        ["Completion", "run reaches a terminal step", "100% (1,250/1,250)"],
        ["Fork equivalence", "prefix events identical", "100% (13/13 tests)"],
        ["Divergence accuracy", "first differing event reported", "100% (13/13 tests)"],
        ["Label precision", "label matches verdict", "100% (146/146 attacks)"],
        ["Validator time", "mean per run, local", "10.4 ms"],
        ["Manim segment", "10-step 1280x720 Scheduler", "6.9 s"],
    ],
    [1.0, 1.3, 1.25],
    "Table 8: Accuracy and parameter register. Values are measured on the shipped corpus.",
)
source()
with open(ROOT / "metrics-results.json", "r", encoding="utf-8") as handle:
    metrics = json.load(handle)
table(
    ["Pack", "Program", "Runs", "Oracle"],
    [
        [entry["packId"], entry["programId"], entry["runs"],
         f"{entry['oracleAccuracy'] * 100:.0f}%"]
        for entry in metrics["programs"]
    ],
    [1.05, 1.65, 0.5, 0.55],
    "Table 9: Per-program reference metrics, 50 seeds each.",
)
source()
para("The per-program table is included rather than only the aggregate: a valid corpus can hide one failing program. All "
     "25 rows are at 100% oracle acceptance. The mean event count and mean run time, reported in metrics-results.json, make "
     "the variation between tiny search traces and larger scheduling or merge traces visible. Timings are local Node "
     "measurements and are not a browser latency claim.", indent=True)
subtitle("IV.1 Case studies: concurrency, paging and trees")
para("The concurrency pack is the clearest demonstration that trace, oracle and presenter are separate. With x=10 and y=20, "
     "the serial program and the two-phase-locking program both finish with x=12 and a conflict edge from T1 to T2. The "
     "lost-update program also commits twice, but finishes with x=11 and two opposite conflict edges, so the conflict graph "
     "has a cycle and the schedule is not serializable. The scene displays the cycle; the oracle still accepts the shipped "
     "lost-update program because the program is explicitly the anomaly. A learner can fork the schedule, remove a lock or "
     "change an initial value and see the first divergence on the timeline.", indent=True)
table(
    ["Program", "Final x", "Conflict edges", "Serializable", "Events"],
    [
        ["Serial", "12", "T1 to T2", "yes", "8"],
        ["Two-phase locking", "12", "T1 to T2", "yes", "15"],
        ["Lost update", "11", "T2 to T1 and T1 to T2", "no", "8"],
    ],
    [1.45, 0.7, 1.75, 0.9, 0.6],
    "Table 10: Concurrency example on x=10, y=20.",
)
source()
para("Paging shows the same separation on a different state. The input uses three frames and the reference string "
     "1,2,3,4,1,2,5,1,2,3,4,5. FIFO yields three hits and nine faults, LRU two hits and ten faults, and Optimal five hits "
     "and seven faults. The oracle re-simulates the policy and compares final frames, fault count and eviction history, so "
     "the difference is measured rather than narrated.", indent=True)
table(
    ["Policy", "Hits", "Faults", "Final frames"],
    [
        ["FIFO", "3", "9", "[5, 3, 4]"],
        ["LRU", "2", "10", "[3, 4, 5]"],
        ["Optimal", "5", "7", "[4, 2, 5]"],
    ],
    [1.2, 0.55, 0.65, 1.3],
    "Table 11: Page-replacement example with three frames.",
)
source()
para("The B+ tree case makes a structural transition visible. For keys 1,19,8,38,21,3,17,34,37,22 and insert value 18, the "
     "program visits the root and correct leaf, inserts 18, and the pack reducer splits a node and promotes 22. The final "
     "tree contains eight nodes and a new root. The oracle checks leaf depth, separator order, key placement and the visited "
     "path. A generated animation is most likely to look right and be wrong in exactly these cases.", indent=True)

figure(FIG / "metrics.png", "Figure 1: Measured reference-corpus accuracy and verification-suite sizes.", 3.25)
source()
para("Table 12 summarises the verification inventory. The TypeScript suite has 981 tests, the Python renderer suite 58, the "
     "fork suite 13, and the red-team attacks 146. The accessibility audit reports zero axe violations after entrance "
     "animation. The mutation suite changes operators, constants and branch conditions and checks that the oracle rejects "
     "semantically wrong programs. The validator corruption matrix covers 1,000 seeds per cell on the original nine "
     "algorithms, with insert, delete, reorder and payload mutations.")
table(
    ["Suite", "Size", "What it protects"],
    [
        ["TypeScript tests", "981", "contract, packs, forks, UI"],
        ["Python renderer tests", "58", "schema, cache, timing, render"],
        ["Fork tests", "13", "prefix reuse, divergence, labels"],
        ["Red-team attacks", "146", "trust labels and escapes"],
        ["Accessibility", "0 violations", "keyboard and contrast"],
        ["Validator corruption", "1,000 seeds/cell", "replay and oracle rejection"],
    ],
    [1.0, 1.0, 1.4],
    "Table 12: Test and verification inventory.",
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
    [1.0, 0.7, 0.9, 0.7, 0.7],
    "Table 13: Pack-level test coverage. n/a means no hand-written wrong-program fixture yet.",
)
source()
para("Scheduling shows the same template carrying four oracle classes. On the shipped example, Priority Scheduling "
     "finishes with the Gantt sequence P1 [0,4], P2 [4,7], P3 [7,8] and a makespan of 8. FCFS, SJF and Round Robin produce "
     "different sequences on the same input, and each oracle re-simulates its own policy. No new drawing component is "
     "introduced for any of the four.", indent=True)
table(
    ["Policy", "Oracle rule", "Makespan"],
    [
        ["FCFS", "ready queue head", "8"],
        ["SJF", "shortest remaining burst", "8"],
        ["Round Robin", "quantum preemption", "8"],
        ["Priority", "lowest priority number", "8"],
    ],
    [1.2, 2.0, 0.7],
    "Table 14: Scheduling policies on the shipped example.",
)
source()

para("Figure 2 shows the program distribution. Coverage is deliberately uneven: arrays carry the most programs because "
     "sorting and searching are the common teaching cases; systems packs carry fewer programs but a richer state. The "
     "relevant claim is not that every subject has equal depth, but that the same trust boundary, fork model and renderer "
     "survive the change of subject. That is what makes the systems topics an architectural test rather than a demo.")
figure(FIG / "coverage.png", "Figure 2: Program coverage by Topic Pack (25 programs).", 3.25)
source()
para("The systems cases are the strongest evidence. In the lost-update schedule, the concurrency oracle reconstructs lock "
     "ownership, the conflict graph and final values; it rejects a schedule that commits the wrong value even when the "
     "event list is well formed. Two-phase locking is accepted and serializable. In paging, FIFO, LRU and optimal produce "
     "different hit/fault sequences on the same reference string, and the oracle checks the sequence rather than the final "
     "cache alone. In the B+ tree, the oracle checks key order, leaf depth and split legality after insertion. These are "
     "the cases where a generated animation is most likely to look right and be wrong.")
para("What does 100% mean? It means the shipped reference corpus is internally valid: the interpreter, validator and oracle "
     "agree on every generated run. It does not mean the oracle is complete, that a learner's edited program is correct, or "
     "that a learner learns more. A learner run can still fail, and the label points to the step where the evidence broke. "
     "The study needed to support a learning claim is specified but not yet run; its parameters are targets, not results.")
para("Threats to validity are mainly construct and external validity. The corpus is generated by the authors, so it can "
     "share assumptions with the implementation. Independent replication, a second oracle implementation and a controlled "
     "learner study are future work. The renderer comparison checks semantic-step parity, not pixel identity. The Manim "
     "timing is a local measurement and will vary by machine. The prior-art claim is a claim about the surveyed systems, "
     "not a formal novelty proof.")
para("The label design follows from the evidence. Reference means the run is one of the shipped programs and its oracle "
     "accepted it. Passes checks means the run is not the reference program but it completed, replayed and passed the same "
     "oracle on the tested inputs. Fails: reason @ step k means the first step where the evidence broke. Error and Stopped: "
     "step limit are separate states, not failures of the algorithm. The label never upgrades: a branch stays at the weakest "
     "evidence it has, which prevents a polished animation from implying a proof.", indent=True)
para("Three construct threats remain. The oracle is written by the same team as the interpreter, so a shared misreading of "
     "the algorithm could pass both; a second implementation is the direct remedy. The corpus uses generated inputs, so it "
     "covers the generators' distribution rather than every boundary case. The fork tests check equivalence on the shipped "
     "adapter paths, not on arbitrary user code. Each threat is testable, and each would narrow the claim rather than "
     "invalidate the architecture.", indent=True)
para("External validity is limited by the topic set. Eight packs are broad enough to show that the contract survives "
     "arrays, pointer structures, graphs, scheduling, paging, trees and transactions, but they are not a census of computer "
     "science. A new pack may reveal an event or reducer that the current catalogue cannot express; the conservative "
     "response is to add the event to the contract and update every consumer, not to special-case the renderer. The pack "
     "checklist in the repository makes that cost visible before the work starts.", indent=True)
para("Future work has two arms. The first is a controlled learner study with prediction, fork and delayed post-test "
     "measures, using the same run tree and labels as the instrument. The second is an independent prior-art and oracle "
     "study: a second implementation of the concurrency oracle, a larger generated corpus and a comparison against a "
     "read-only trace baseline. Neither is required for the artifact claim, but both are required before a learning or "
     "novelty claim can be stated without qualification.", indent=True)
para("The practical implication is that a topic pack is a small, reviewable unit: data, builtins, reducers, one oracle and "
     "programs. A department can add a subject without changing the trace contract or the drawing code. The same property "
     "makes the artifact auditable: a reviewer can follow the chain from source to event, from event to replay, from replay "
     "to oracle, and from replayed state to SVG and video.")

# ---------------------------------------------------------------- V
para("The claim register is deliberately narrow. The engine claim is corpus validity: the reference programs complete, "
     "replay and pass their oracles on 1,250 generated runs. The fork claim is confined to the fork suite: data forks equal "
     "fresh runs on the same edit, decision forks change only the chosen boundary, and the first divergence is reported. The "
     "Cinema claim is feasibility: one plan drives SVG and Manim and a local segment renders in 6.9 s. The concurrency claim "
     "is a worked case study and an independent conflict-graph oracle, not a production isolation-level implementation. None "
     "of these is a learning claim.", indent=True)
table(
    ["Claim", "Evidence", "Not claimed"],
    [
        ["Trace correctness", "1,250/1,250 completion, replay, oracle", "all possible programs"],
        ["Fork correctness", "13 fork tests", "all conflict schedules"],
        ["Cinema feasibility", "6.9 s local segment", "60 fps or throughput"],
        ["Concurrency novelty", "lost-update/2PL case + oracle", "first historical claim"],
        ["Learning", "design + study module", "measured gain (not run)"],
    ],
    [1.1, 1.9, 1.55],
    "Table 15: Claim register: what the evidence supports and what it does not.",
)
source()
para("The validator corruption matrix is the adversarial baseline behind the trust label. Each row deliberately damages a "
     "valid trace; the validator must reject it before the oracle is consulted. The current matrix covers sequence gaps, "
     "duplicate sequence numbers, unknown event types, missing or extra payload keys, payload type changes, stale reducer "
     "values for compare/swap/write/queue/stack/set-var, final-state mismatch, summary-count mismatch, schema-version "
     "changes and bad source references. All cells reject on the original nine algorithms, with 1,000 seeds per cell.", indent=True)
table(
    ["Corruption kind", "Rejection"],
    [
        ["sequence gap / duplicate", "100%"],
        ["unknown event type", "100%"],
        ["payload missing / extra / type", "100%"],
        ["stale reducer state", "100%"],
        ["final state mismatch", "100%"],
        ["summary count or schema version", "100%"],
        ["bad source reference", "100%"],
    ],
    [1.75, 0.8],
    "Table 16: Validator corruption matrix; 1,000 seeds per cell on the original nine algorithms.",
)
source()
para("The matrix is not a proof that every corruption is caught. It is a reproducible adversarial baseline and a direct "
     "input to the label: if a trace is damaged, the validator fails it before any oracle can accept it. Together with the "
     "mutation suite, it separates two questions that are often conflated: whether the algorithm is wrong and whether the "
     "trace faithfully describes what the algorithm did.", indent=True)

title("Conclusion")
para("TraceViz treats a run as both the object of learning and the object of evidence. A deterministic interpreter emits "
     "typed events; independent Topic Pack oracles judge each branch; a run tree makes values, decisions and code forkable; "
     "and a content-addressed Cinema presenter renders the same semantic steps in Manim while keeping SVG authoritative. The "
     "reference corpus of eight packs and 25 programs is complete, replay-valid and oracle-accepted on 1,250 generated runs, "
     "and the validator, mutation and red-team suites provide adversarial evidence. The most distinctive contribution is the "
     "forkable concurrency schedule with an independent serializability oracle. The next step is a controlled learner study "
     "and an explicit prior-art comparison; the present paper establishes the architecture, the trust boundary and the "
     "reproducible reference evidence, not a learning effect.", indent=True)

# ---------------------------------------------------------------- references
title("References")
refs = [
    "[1] T. Ku et al., “TheoremExplainAgent: Towards multimodal explanations for theorem understanding,” ACL 2025, pp. 6663-6684. DOI: 10.18653/v1/2025.acl-long.332.",
    "[2] Y. Chen, Y. Lin, and J. Shou, “Code2Video: A code-centric paradigm for educational video generation,” arXiv:2510.01174, 2025.",
    "[3] X. Ji et al., “EduVisBench: A benchmark for evaluating pedagogical visualization,” ICLR 2026; arXiv:2505.16832.",
    "[4] J. Lopez, C. Hinojosa, and B. Ghanem, “SGA: Symbolic layout verification for generated diagrams,” Findings of EMNLP 2026. DOI: 10.18653/2026.findings-emnlp.454.",
    "[5] A. Joshi et al., “LLM2Manim: Generating Manim animations from text,” arXiv:2604.05266, 2026.",
    "[6] G. Noviello et al., “AI-generated traces for novice programmers,” ITiCSE 2026. DOI: 10.1145/3803400.3809346.",
    "[7] Y. Wang et al., “EE-Eval: Evaluating interactivity of generated explorables,” AIED 2026. DOI: 10.1007/978-3-032-29755-6_9.",
    "[8] L. Gao et al., “PAL: Program-aided language models,” ICML 2023, PMLR 202, pp. 10764-10799.",
    "[9] Q. Lyu et al., “Faithful chain-of-thought reasoning,” IJCNLP-AACL 2023. DOI: 10.18653/v1/2023.ijcnlp-main.20.",
    "[10] A. Gu et al., “CRUXEval: A benchmark for code reasoning, understanding and execution,” ICML 2024, PMLR 235, pp. 12931-12950.",
    "[11] J. Chen et al., “REval: Evaluating runtime behavior reasoning,” ICSE 2025; arXiv:2403.16437.",
    "[13] C. D. Hundhausen, S. A. Douglas, and J. T. Stasko, “A meta-study of algorithm visualization effectiveness,” J. Visual Languages and Computing, vol. 13, no. 3, pp. 259-290, 2002.",
    "[14] T. L. Naps et al., “Exploring the role of visualization and engagement in computer science education,” ITiCSE Working Group 2002. DOI: 10.1145/960568.782998.",
    "[15] M. D. Byrne, R. Catrambone, and J. T. Stasko, “Evaluating animations as student aids in learning computer algorithms,” Computers & Education, vol. 33, no. 4, pp. 253-278, 1999.",
    "[16] B. Tversky, J. B. Morrison, and M. Betrancourt, “Animation: can it facilitate?,” Int. J. Human-Computer Studies, vol. 57, no. 4, pp. 247-262, 2002.",
    "[17] J. Sorva, V. Karavirta, and L. Malmi, “A review of generic program visualization systems for introductory programming education,” ACM Trans. Computing Education, vol. 13, no. 4, pp. 1-64, 2013.",
    "[18] J. Sorva, J. Lönnberg, and L. Malmi, “Students’ ways of experiencing visual program simulation,” Computer Science Education, vol. 23, no. 3, pp. 207-238, 2013.",
    "[19] G. L. Nelson, B. Xie, and A. J. Ko, “Comprehension first: Evaluating a novel pedagogy and tutoring system for program tracing,” ICER 2017. DOI: 10.1145/3105726.3106178.",
    "[20] M. T. H. Chi and R. Wylie, “The ICAP framework: Linking cognitive engagement to active learning outcomes,” Educational Psychologist, vol. 49, no. 4, pp. 219-243, 2014.",
    "[22] A. J. Ko and B. A. Myers, “Debugging reinvented: Asking and answering why and why not questions about program behavior,” ICSE 2008, pp. 301-310.",
    "[23] S. Fincher et al., “Notional machines in computing education,” ITiCSE Working Group 2020. DOI: 10.1145/3437800.3439202.",
    "[24] P. J. Guo, “Online Python Tutor: Embeddable web-based program visualization for CS education,” SIGCSE 2013. DOI: 10.1145/2445196.2445368.",
    "[25] H. Bastani et al., “Generative AI without guardrails can harm learning,” PNAS, vol. 122, no. 26, 2025.",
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
doc.save(OUT / "TraceViz_IEEE_Manuscript.docx")
print("wrote", OUT / "TraceViz_IEEE_Manuscript.docx")
