# TraceViz — Design Contract v1

Visual QA is pass/fail against this document. `design-reviewer` enforces it; `/design-check` runs
the checklist. Presentation lives in RSL/UI only — never in VTA.

---

## 1. Material

TraceViz should read like a technical plate from a well-set textbook, not a SaaS landing page.

- **Paper** — warm off-white background. One paper tone; no layered cards with different whites.
- **Ink** — near-black for text and structure. Not pure black.
- **Vermilion** — the single signal color. Reserved for the active step, divergence, and errors.
  Never decorative. Never a second accent hue.

Everything else is grayscale. If a screen has two colors competing for attention, one is wrong.

## 2. Type

- One sans-serif for UI, one monospace for values, indices, and trace payloads.
- Numbers in the state inspector are monospaced and tabular.
- No display fonts, no all-caps body copy, no letter-spaced headings for decoration.

## 3. Layout

- The visualization is the hero. Controls are quiet and physically close to what they control.
- Reading order: current step → state → explanation. Never the reverse.
- No three-card feature grids, no hero + subtitle + two CTA stacks, no floating badges.
- Empty space is allowed. Do not fill it with illustration.

## 4. Motion

- Motion communicates change of state, nothing else.
- Animate `transform` and `opacity` only. No `width`/`height`/`top`/`left` animation.
- Event → animation is a **data table** (event type → recipe), not hand-written per scene.
- Every transition must be interruptible by step controls.
- Honor `prefers-reduced-motion: reduce`: jump to the end state, keep highlighting.

## 5. Hard fail list

Any one of these fails review:

- Gradient of any kind (`linear-`, `radial-`, `conic-`)
- Glow or colored blur (`0 0 Npx` shadows, neon edges)
- Glassmorphism (`backdrop-filter`)
- Emoji used as an icon or label ornament
- Stock illustration, 3D blob, abstract mesh, or decorative SVG
- Three-card grid used as the default section layout
- More than one signal color
- Arrows or edges positioned by raw coordinates instead of entity IDs
- State that is computed in the renderer/web layer instead of read from the trace

## 6. Accessibility

- Visible focus ring on every interactive control; never `outline: none` without a replacement.
- Keyboard: play/pause, previous, next, and step must all work without a pointer.
- Contrast ≥ 4.5:1 for body text, ≥ 3:1 for large text and focus indicators.
- Step changes announce politely (`aria-live="polite"`); do not announce every animation frame.
- Color is never the only carrier of meaning: pair vermilion with a label, icon shape, or border.
- Interactive targets ≥ 24×24 CSS px, ideally 44×44.

## 7. Trace viewer specifics

- Every frame is derived from `replay_trace(trace, up_to_seq=k)` semantics. The viewer must not
  maintain a parallel algorithm implementation.
- Components are keyed by stable entity IDs (`node_id`, `edge_id`, index), not array position.
- The state inspector shows semantic state only: array, visited, queues, stacks, edges.
- Speed control changes playback rate, not event ordering.
- Drill-down ("why did this happen?") answers from the current event and its payload. If the trace
  cannot answer, say so — do not let the LLM invent a reason.

## 8. Review output format

`design-reviewer` returns a table: `[PASS/FAIL] | screen | check | evidence | fix (file:line)`.
Screens to capture: start, mid-execution, final/receipt, plus the state inspector open.
