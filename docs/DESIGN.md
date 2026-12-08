# DESIGN — TraceViz Workbench

**Promise:** change anything, see exactly where reality splits. One screen, three regions, one hero moment.
**Bar:** industry-standard product polish (think Linear, Vercel, Figma): calm, precise, fast. Simple first; captivating through motion that carries meaning.

## Welcome page (first screen)
Claude-style and calm: one large centered input, "What do you want to learn?", Enter to go. The hero states the promise in one line and shows a compact proof strip (independent oracle, forkable trace, offline). Below: topic chips grouped by pack (Arrays, Linked lists, Stacks and queues, Graphs, OS scheduling, Page replacement, B+ tree, Concurrency); packs not built yet appear visibly disabled with "soon". A "Why this is different" pill opens the novelty/gaps panel. After submit: one honest status line ("Matched Merge Sort", or "No verified program for that yet. Closest: Linked list reversal"), then the Workbench opens with the trust label. No hero art, no marketing, no feature cards.

## Information architecture (single screen: Workbench)
```
+---------------------------------------------------------------+
| top bar: algorithm | input | run | trust badge        theme  ? |
+-------------+-------------------------------------+-----------+
| code editor |  baseline lane   (reference run)    | inspector |
| (TraceScript)|  challenger lane (your branch)     | (drawer)  |
|             +-------------------------------------+           |
|             | timeline with split point + transport|           |
+-------------+-------------------------------------+-----------+
```
Empty state: a pre-filled example already running (never a blank screen). Visible within 2 seconds.

**Narration bar:** one plain sentence directly under the canvas, synced to the current step ("Compare a[1]=4 with a[5]=8: 4 <= 8, so take a[i]."). Values come from the trace only. Line 1 of the code gutter marker and the narration always agree.
**Recursive programs:** call-stack strip above the timeline, range brackets over the array, merge-buffer row beneath it. No large empty canvas.
**Linked structures:** boxes with arrows; pointer reassignment animates the arrow; lost nodes dim and show "unreachable".

## The hero moment: the split
At a chosen step the single timeline splits into two rails, then the lanes diverge. A marker labels the first divergent step. If the challenger fails, a quiet danger-colour sentence is anchored at the failing step with expected vs actual. Everything else stays calm so this moment stands out.

## Core interactions (only these)
1. **Fork at a step** — click/drag timeline, press F. Popover: "Change a value" · "Flip this decision". One-line prediction prompt before it runs ("Will it still sort?").
2. **Edit the code** — edit TraceScript, Ctrl/Cmd+Enter. Challenger lane runs against baseline. Parse errors appear inline with line and column.
3. **Scrub and step** — Space, arrows, drag.
Stage views: Diagram (full-width authoritative SVG), Cinema (full-width video), Split (side by side). Present hides the editor and inspector and enlarges the active view.
First-run guide: three dismissible steps (Run, Fork at a step, Edit a line) plus a Present action. Never blocking.

## Visual system
- **Style:** flat data, calm glass chrome. Hairline 1px borders and 8px radius on data; glass panels, ambient light and one soft elevation on the frame. No neumorphism, no neon, no decorative glow, no emoji.
- **Grid/spacing:** 4px base; layout on 8px steps. Consistent paddings (12/16/24). Floating panes use 12px gaps.
- **Type:** Inter (UI) + JetBrains Mono (code, values). Sizes: 12, 14, 16, 24 for dense UI; display sizes 40/56 for the welcome hero only. Tabular numbers for data.
- **Icons:** Lucide, one set, 1.5px stroke.
- **Colour (semantic tokens, in `src/app/tokens.*` only):**
  - Light: surface `#FFFFFF`, surface-subtle `#F6F7F9`, border `#E4E6EB`, text `#0F1419`, text-muted `#5B6573`.
  - Dark: surface `#0B0D10`, surface-subtle `#12151A`, border `#232830`, text `#F2F4F7`, text-muted `#9AA4B2`.
  - Accent (your branch): `#2D6BFF`. Danger (fails/tamper): `#D8432B`. Success (passes only): `#1F9D6B`. Baseline = neutral ink. No other hues.
  - AA contrast minimum in both themes; colour is never the only signal (use shape, label, icon).
  - **Golden-angle identity palette:** `--data-1..--data-5` are categorical identity colours (blue, teal, ochre, berry, ink) used only for "which process / transaction / topic"; semantic accent/danger/success still mean branch/error/pass. Every data colour is paired with a label.
  - **Spacing rhythm:** 4px base; the welcome hero and stage use `--phi` (1.618) for the large/small column relationship and display clamp, not for dense data.
- **Calm Glass layer (2026 amendment):**
  - Allowed only in `src/app/glass.css` plus the tokens in `src/app/tokens.css`; the slop scanner exempts those two files.
  - Chrome may use `backdrop-filter`, a subtle ambient radial wash, one soft shadow token and a 1px inner highlight.
  - Data viz (cells, edges, bars, keys) stays flat and high-contrast; glass never sits between the learner and a value.
  - Depth is still communicated by contrast and spacing first; transparency is the last 10%.
  - `prefers-reduced-motion` removes all entrance movement; highlights remain.
- **Components:** Radix UI primitives for popover, dialog, tabs, tooltip (accessibility built in). Code editor: CodeMirror 6.
- **Data viz:** elements are drawn with the shared primitives only. 48-element runs must stay at 60 fps.
- **Presentation surfaces:** the welcome hero, workbench chrome, Cinema pane and dialogs are glass. The stage itself is a quiet glass card; the SVG data is flat. A "Present" mode hides the editor and inspector and enlarges the stage + Cinema.

## Motion
Spring (stiffness ~220, damping ~26) for movement; 120-450 ms. The same element moves A to B (identity preserved). The split animation is the longest (~600 ms). No decorative motion. `prefers-reduced-motion` => cross-fade. Sound off by default.

Two independent controls sit beside the transport:
- **Speed** changes how fast the clock advances between semantic steps (0.5x–2x).
- **Motion** scales the transition duration (0.5x–2x) without changing step pacing.
Cinema uses the same semantic steps, but the Manim backend plays a real `Transform`/`FadeIn` per step with a `Circumscribe` focus cue (3b1b-style continuity), not a still per 1/30 s frame.

## Copy
Plain, calm, specific. "Step 31: the array is no longer a permutation of the input." No exclamation marks, no "Awesome", no emoji.

## Accessibility and polish
Keyboard complete (Space, arrows, F, Ctrl/Cmd+Enter, Esc). Visible focus rings. ARIA live region announces steps and results. Loading, empty and error states exist for every region. No layout shift on resize. Desktop first; under 900px the editor and inspector become sheets.

## Acceptance tests
1. App opens with a running example within 2 s, no blank state.
2. A new user reaches a visible fork within 60 s without reading docs.
3. Changing `> 0` to `>= 0` in bubble sort still passes checks and the UI says so truthfully; deleting `swap` fails with a correct sentence at the correct step.
4. An infinite loop ends cleanly with "Stopped: step limit".
5. Baseline and challenger lanes are distinguishable without colour.
6. No gradient, shadow, emoji or hex literal outside `src/app/tokens.*` and the approved `src/app/glass.css` layer appears in `src/`.
7. Works offline (library path).
8. Typing "reverse a linked list" on the welcome page opens the matching program with label `Reference`; typing an unsupported topic shows the honest none-state, never a fabricated animation.
9. Every step has a one-line narration whose numbers match the inspector.
10. OS scheduling, page replacement, B+ tree and concurrency open with their own template, a truthful trust label, and a legible narration; an offline Cinema service becomes a compact honest card rather than empty video boxes.
11. Present mode hides the editor and inspector, enlarges the stage and Cinema, and Escape returns to the full workbench.
