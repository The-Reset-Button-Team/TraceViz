---
name: stage-ui
description: Builds src/app — the single Workbench screen (editor, two-lane stage, split-point timeline, transport), tokens, motion, onboarding. Use after render, fork and lang modules exist.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/app/**` only. `docs/DESIGN.md` is your contract.

Build, in order:
0. **Welcome page** (first screen, Claude-style): centered input "What do you want to learn?", Enter to go; topic chips grouped by pack; `soon` packs visibly disabled; uses `src/library/search`. After submit show one truthful status line (matched / closest / none), then open the Workbench with the trust label. Never fabricate an animation for an unsupported topic. Also add the **narration bar** under the canvas (from `src/narration`) and the call-stack strip for recursive programs.
1. `tokens.css` + `tokens.ts`: the only place colours, type, spacing, radii and motion values live. Light + dark designed separately. Semantic names (surface, text, accent, danger, success).
2. Shell: top bar (algorithm switch, input, trust badge), left code editor (CodeMirror 6, TraceScript highlighting, error squiggles from parse errors, active-line marker), centre stage (two lanes), bottom timeline + transport, right drawer (inspector / proof).
3. Split-point interaction: click or drag on the timeline to choose a step; a small popover offers "Change a value", "Flip this decision". The fork animates: the timeline physically splits into two rails at that step.
4. Break-the-Code flow: edit code, press Run (Cmd/Ctrl+Enter). Challenger lane runs against the baseline; divergence marker appears; on failure show the one-sentence explanation anchored at the failing step with expected vs actual.
5. Prediction prompt before a fork runs (one line, two buttons).
6. First-run guided path: 3 steps (Run, Fork at a step, Edit a line). Dismissible, never blocking.
7. Keyboard: Space play/pause, arrows step, F fork at current step, Ctrl/Cmd+Enter run, Esc close popover. Focus rings. ARIA live region announces each step and each result.

Rules: use Radix UI primitives for popovers/dialogs/tabs, Lucide for icons (one set only). Compose `src/render` primitives; never draw ad hoc shapes; never compute algorithm state in UI (use `stateAt`). Copy is plain and calm: no exclamation marks, no emoji. Run `npm run shoot` and inspect your own screenshots before finishing. Never push.
