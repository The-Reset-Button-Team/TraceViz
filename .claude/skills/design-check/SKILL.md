---
name: design-check
description: Run the TraceViz design contract against the web app and report pass/fail with evidence.
argument-hint: "[screen or route]"
allowed-tools: Read Grep Glob Bash
---

Review the web UI at **$ARGUMENTS** (or the whole app if omitted) against `docs/DESIGN.md`.

## 1. Preconditions

- `apps/web/package.json` must exist. If not, report "no runnable web app yet" and stop.
- Start the app in the background. Capture the exact URL.

## 2. Screenshot

Use the `design-reviewer` agent for the visual pass. If you do it inline, prefer Playwright MCP;
otherwise use `npx playwright screenshot`.

Capture: start, mid-execution with inspector open, final/receipt, error state, reduced-motion state.

## 3. Fail conditions (from DESIGN.md)

- Gradient, glow, glassmorphism
- Emoji icon, stock illustration, decorative SVG
- Three-card grid as default layout
- More than one signal color
- Coordinate-positioned arrows instead of entity IDs
- State computed in the renderer/web layer
- Missing focus ring, contrast < 4.5:1, motion not reduced

## 4. Accessibility spot-check

- Tab through every control; focus must always be visible.
- Play/pause/prev/next/step work by keyboard.
- Step change announced once (`aria-live="polite"`), not per frame.
- `prefers-reduced-motion` jumps state and keeps the highlight.

## 5. Report

Table: `[PASS|FAIL|SKIP] | screen | check | evidence | fix (file:line)`.
End with `Verdict: PASS` or `Verdict: FAIL (N issues)`. Never claim a screenshot you did not take.
