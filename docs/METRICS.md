# METRICS — what we measure, and how it goes in the paper

This file separates **what we can measure now** from **what needs a study**. No
number here is a learning claim unless it is labelled as one.

## 1. Accuracy (the first parameter)

| Metric | Definition | Where | Current evidence |
|---|---|---|---|
| Reference oracle acceptance | Shipped program runs accepted by its pack oracle / generated runs | `npm run metrics` | 1250 / 1250 runs (8 packs, 25 programs, 50 seeds); see `metrics-results.json` |
| Replay validity | Runs whose events replay to the declared final state / runs | `npm run metrics` | 1200 / 1200 |
| Completion rate | Runs ending `completed` / runs | `npm run metrics` | 1200 / 1200 |
| Oracle rejection of wrong programs | Wrong/mutated programs rejected by the oracle / mutants | `tests/red-team/break-code.test.ts`, `tests/mutation/sweep.test.ts` | Covered by the test sweeps; report exact counts from the test run |
| Fork equivalence | Data-fork result equals a fresh run on the edited input | `tests/fork/fork.test.ts` | Part of the fork suite |
| Divergence accuracy | `firstDivergence` equals the first re-executed difference | fork/vta tests | Part of the fork suite |
| Label precision | A displayed trust label never claims more than the evidence | label/red-team tests | `Never upgrade` tests; browser checks |
| Search precision@1 | Welcome-query → intended program / queries | `tests/library/search.test.ts` | Alias/typo/tag suite; add a fixed query set before the paper |
| Animation-step fidelity | Each video step maps to the same `stateHash` / sequence as SVG | Cinema metadata + renderer tests | Schema/timing tests; add a sampled golden set |
| Pixel/geometry parity | Pillow and Manim draw the same plan | `renderer/tests` | Planner tests; Manim smoke; add pixel goldens for the four new templates |

**Important honesty rule:** 100% reference oracle acceptance is expected and is
not evidence that learners learn. It shows the reference corpus is valid. Learner
accuracy is the proportion of learner-edited runs accepted by the oracle, and it
must be reported with the input distribution and seed count.

`txn_lost_update` is intentionally an anomaly: its oracle accepts the
lost-update result. Serializability is reported separately (the scene says
`Conflict cycle`), so “oracle accepted” must not be read as “serializable”.

## 2. Performance and rendering

| Parameter | Metric |
|---|---|
| Interpreter | mean / p95 run time, events per second, steps per run |
| Replay | `stateAt` latency, checkpoint hit rate, frames replayed |
| Fork | fork latency, prefix events reused, divergence latency |
| Checks | 50-input check time, cache hit rate |
| Cinema | segment render time, cache hit rate, prefix reuse ratio, bytes/pixels rendered |
| Playback | dropped frames, clock drift events, resync count |
| UI | first visible frame (TTFF), 60 fps budget, number of SVG entities, layout cache hit rate |
| Backends | Manim vs Pillow render time and codec output for the same segment |

The current `npm run metrics` reports local Node run time only. Section 2’s
Cinema/browser numbers need the telemetry already present in
`src/cinema/telemetry.ts` and a short browser benchmark script.

## 3. Learning and UX (requires the study harness)

Four arms already exist in `src/study`: `text`, `svg`, `cinema_passive`,
`cinema_interactive`.

| Parameter | Metric |
|---|---|
| Knowledge | pre/post/delayed score, normalized gain |
| Transfer | unseen-input or unseen-policy performance |
| Prediction | pre-fork prediction accuracy |
| Diagnosis | correct first-divergence location / correct failure reason |
| Engagement | forks per session, code edits, attempts, time on task |
| Retention | delayed post-test difference |
| Load/usability | NASA-TLX or SUS, optional |
| Effects | effect size with confidence intervals, sample size, exclusions |

The paper should report the study design, sample size, randomisation unit,
drop-outs, and limitations. Do not report a learning effect from the 1200-run
reference corpus.

## 4. Novelty-specific measurements

For N8 (forkable concurrency):

- number of distinct schedules covered by the test corpus;
- conflict-graph / serializability agreement with the independent reference;
- lost-update detection and lock-removal mutant detection;
- fork prefix reuse and divergence accuracy;
- correctness of the final shared values under each schedule.

For N7 (packs):

- number of subjects/programs shipped;
- lines of engine code changed when adding a subject;
- oracle acceptance across packs;
- renderer/SVG/Cinema parity for each template.

## 5. Reproduce

```bash
npm run metrics
# writes metrics-results.json and prints a per-pack table
METRICS_SEEDS=200 npm run metrics   # larger sweep
```

Use the test suites for the adversarial numbers:

```bash
corepack pnpm test -- tests/red-team tests/mutation tests/fork
```

## 6. Current numbers (reference corpus)

As produced by `npm run metrics` with 50 seeds:

| Packs | Programs | Runs | Completion | Replay valid | Oracle accepted |
|---|---|---|---|---|---|
| 8 | 25 | 1250 | 100% | 100% | 100% |

These are **corpus validity** numbers, not learning outcomes. Report them as
such, with the seed count and date.

## 7. What not to claim

- “Users learn more” without a study.
- “Faster than tool X” without matched hardware and workload.
- “Accurate” as a single number: split it into oracle accuracy, replay
  accuracy, label precision, divergence accuracy and animation-step fidelity.
- “First in the world” without the prior-art search described in
  `docs/research/novelty-and-gaps.md`.
