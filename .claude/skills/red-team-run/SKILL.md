---
name: red-team-run
description: Launch the red-team agent against the validator and UI trust claims and summarise escapes. Use at the end of each phase.
---
# Red-team run

1. Make sure tests pass first (`npm run test`).
2. Delegate to the `red-team` subagent: attack the validator, reducer, renderer refusal path and the Tamper UI.
3. Read `tests/red-team/ESCAPES.md`.
4. For each escape, create an entry in `docs/HANDOFF.md` addressed to `vta-core` (or the owning agent) with: input, why it slipped, suggested fix. Do NOT patch the validator from here.
5. After fixes, re-run. Phase gate: zero escapes. Report the final count honestly, including how many attacks were tried.
