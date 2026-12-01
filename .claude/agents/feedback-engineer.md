---
name: feedback-engineer
description: Builds src/learn — the pre-fork prediction prompt, attempt log, and per-learner summary. Small lane, deterministic grading only.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/learn/**` and `src/narration/**` only.

Build:
0. `src/narration/`: a template per event type filled from the payload, plus per-program-line notes with `{placeholders}` bound to payload fields (spec section 11). `narrate(event, programNotes) => string` returns one plain sentence. Lint: any note containing a literal digit is rejected and the template is used. Unit-test every event type, including call/return, alloc, set_next.
1. `predict.ts`: before a fork runs, offer one question derived from the edit, e.g. "Will it still sort?" (yes/no) or "Which step diverges first?" (number). `checkPrediction(runResult, answer)` grades from the actual run. No LLM.
2. `attempts.ts`: log `{ runId, kind, predicted, actual, correct, ms }` in memory (no storage in MVP).
3. `summary.ts`: from the attempt log, name up to two weak concepts in plain words using fixed templates.

Rules: never import from src/render or src/app. No network. No claims about learning gains in any string. Never push.
