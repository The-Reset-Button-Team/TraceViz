# Evidence notes (read before writing any claim)

1. **d = 0.67 and "83% vs 78%"** in the original deck come from LLM2Manim (#5), not from this
   project. Verified 2026-12-01 from the arXiv abstract: a 100-undergraduate within-subject study.
   Do not present these as this project's results.
2. **99.8%, d = 0.94, d = 0.41** in the original deck are now traceable, but not as one result.
   99.8% is ALGOGEN's (#26) task success rate versus 82.5% on 200 LeetCode tasks: success, not
   correctness. d = 0.94 (engagement) and d = 0.41 (cognitive load) are from LLM2Manim (#5). If the
   deck combined them into one claim, treat that combined claim as unsupported.
3. **Verification is not new in general.** SGA (#4) verifies layout deterministically; ALGOGEN (#26)
   generates verifiable VTA traces with a deterministic renderer; PAL (#8) and Faithful CoT (#9) use
   executors. The defensible niche is semantic, oracle-judged runs plus learner-driven forks and
   edits, not verification by itself.
4. **Animation alone is weak.** #6 (ITiCSE 2026, peer reviewed) found short-term gains only; #13 and
   #15 point to engagement and prediction.
5. **Erroneous-example effects are inconsistent** in follow-up reviews of #21. Treat Break the Code
   as a hypothesis.
6. **"Passes checks" is not proof.** It means the run matched oracles on N seeded inputs.
7. **Preprints** (#2, #5, #12, #26) are not peer reviewed in this pack's sources. #4 and #7 were
   preprints when the pack was built but are now published (Findings of EMNLP 2026; AIED 2026).
8. **Still unchecked:** SJR quartiles (no tier is claimed). PVLS from the original deck remains
   ambiguous; ALGO6GEN resolves only to ALGOGEN (#26). All table identifiers and venues were checked
   on 2026-12-01; see `papers.md` verification notes.
9. **CRUXEval numbers (#10):** 63% is GPT-4's output-prediction pass@1 without CoT; 67% is input
   prediction without CoT. With CoT the best reported output score is 81.9%. Do not cite 63% as the
   best result.
10. **Report format:** observed results and target values in separate tables.
11. **Cinema is a hypothesis, not a result.** Manim video rendering and partial segment reuse are
    engineering claims until measured. Report TTFF, fork-update latency, cache-hit ratio, bytes
    reused, fidelity, and drift in an observed table; keep targets separate. The learning gain of
    changeable video is unproven (#6, #16), and LLM2Manim's d = 0.67 (#5) is prior work.
