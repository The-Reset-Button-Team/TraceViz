# Cinema — research notes

Status: design hypothesis and evaluation plan. Nothing here is a project result unless the
table says “observed”. Targets are labelled.

## Claim to test (N6)

**Step-forkable, content-addressed Manim cinema synchronized to an oracle-checked trace, with
honest divergence and prefix reuse.**

Closest prior work:
- **ALGOGEN (#26)** decouples trace generation from rendering and verifies generated traces, but
  does not let a learner fork a run, edit a decision, or show a per-run trust label.
- **Python Tutor (#24)** shows a real step-through trace on a single linear timeline.
- **Whyline (#22)** answers “why did / why didn’t” from execution traces; it is a debugging
  question tool, not a forkable visual world.
- **TheoremExplainAgent (#1)** and **Code2Video (#2)** generate Manim explainers with
  planner/coder agents; reported layout problems are the reason TraceViz fixes layout from the
  trace. **SGA (#4)** verifies symbolic layout deterministically (spatial only).
- HLS/segment caching is standard streaming engineering; the research claim is the coupling of
  content-addressed segment reuse to an **immutable, oracle-judged run tree**, not the caching
  itself.

## Why interaction might matter

| Evidence | Use |
|---|---|
| #13 Hundhausen et al. | How learners use a visualization matters more than what it shows |
| #14 Naps et al. | Engagement ladder; viewing alone is weak |
| #15 Byrne et al. | Prediction before running may drive learning |
| #20 Chi & Wylie (ICAP) | Passive < active < constructive < interactive frame |
| #16 Tversky et al. | Animation helps less than expected unless congruent and controllable |
| #6 Noviello et al. (ITiCSE 2026) | Short-term gains only; no long-term exam effect in a large CS1 study |
| #5 LLM2Manim | 83% vs 78%, d = 0.67 — **prior work**, not this project’s result |

## What Cinema adds operationally

- Video is a **downstream** view: the trace and SVG inspector remain authoritative.
- A segment key is a content hash of `(state before, events in the segment, layout/recipes/theme/
  fonts/renderer versions)`. Equal prefixes are reused across runs; a fork re-renders only the
  segment containing the edit and the suffix.
- The video marks the fork/divergence step and shares one semantic clock and speed with the SVG
  stage, so the two views cannot drift semantically.

## Metrics

Observed and target values must be reported in separate tables.

| Metric | Definition | Target (not a result) |
|---|---|---|
| TTFF | time from opening a run to the first video frame | p50 < 2 s, locally cached |
| Fork update | time from edit to the divergent suffix playing | p50 < 1.5 s with prefix reuse |
| Cache hit ratio | reused segment keys / requested keys after an edit | ≥ 60% for a data fork after step 10 |
| Bytes reused | cached segment bytes / total bytes for the new run | ≥ 50% for a late fork |
| Video-step fidelity | max offset between a manifest event time and the narrated step | ≤ 1 frame at 30 fps |
| Playback drift | SVG clock vs video time | < 100 ms after resync |
| Dropped frames | reported by the video element | 0 on a 48-event local run |
| Export duration | time to stitch a run | target < 10 s local |
| Learning outcomes | pre/post/delayed per arm, n, mean, CI | observed only |

## Study harness design

Four arms, block randomization (block 8, two per arm), seeded by `STUDY_SALT`:

| Arm | Learner experience |
|---|---|
| `text` | static written explanation of the step |
| `svg` | interactive SVG Workbench (fork/edit) |
| `cinema_passive` | SVG + Manim video playback, no fork in video |
| `cinema_interactive` | SVG + Manim video, fork/edit/divergence/export |

Consent version is recorded before assignment. Pre-test, post-test, and delayed test use a fixed
item bank and exact grading; delayed due from `STUDY_DELAYED_DAYS`. Logs are pseudonymous
(`study_id`), include render telemetry, and never include email/name. Export is JSON/CSV.

## Evidence cautions

- Animation alone is weak (#6, #13, #16); Cinema is a hypothesis about **changeable** video, not
  an established learning gain.
- The LLM2Manim effect sizes (#5) belong to that paper; do not present them as TraceViz results.
- The optimizer claim is engineering: measure cache hit ratio and latency; do not claim that
  partial rendering improves learning without a study.
- Preprints in the pack (#2, #5, #12, #26) are not peer reviewed in its sources.
- Report sample size, exclusions, confidence intervals, and limitations; keep target and observed
  tables separate.

## Open items

- Prior-art search for time-travel debugging / live programming / incremental video rendering.
- Whether a 4-arm study is feasible; attrition and arm contamination.
- GPU/OpenGL driver variance; pixel goldens are CPU/llvmpipe only.
