---
name: design-check
description: Run the TraceViz design and UX checklist against the current UI. Use after UI changes or before a demo.
---
# Design check

1. `npm run shoot`; open screenshots in `.artifacts/screens/` (empty, running, fork popover, forked, failed; light and dark; 1440 and 900 wide).
2. Fail on: gradient, shadow, glass, emoji, stock art, three-card grid, hex outside `src/app/tokens.*`, second icon set, off-grid spacing, text under AA contrast, missing focus ring, decorative motion.
3. Product promise: first fork within 60 s unaided; baseline vs challenger distinguishable without colour; divergence step obvious in under 3 s; failure sentence correct and readable.
4. Polish: aligned baselines, consistent radii, loading/empty/error states, no layout shift, smooth 48-element runs.
5. Output a numbered pass/fail list with file:line fixes. Do not edit in this skill; hand fixes to `stage-ui`.
