# TraceViz UI Design System (`ui/elegance-pass`)

Editorial "scientific notebook" presentation layer built on React 19, Vite, and Tailwind CSS 4, strictly honoring [`docs/DESIGN.md`](DESIGN.md).

## 1. Surface & Color Tokens (`apps/web/src/index.css`)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--surface-0` (`--paper`) | `#f6f3ec` | `#11100d` | App canvas / page ground |
| `--surface-1` | `#fbf9f4` | `#181612` | Panels, cards, header, footer |
| `--surface-2` (`--paper-raised`) | `#efe9dd` | `#221f19` | Raised controls, code blocks, active pseudocode row, SVG cells |
| `--surface-3` | `#e5decb` | `#2d2921` | Hover wells, progress tracks, active SVG cells |
| `--ink` | `#1f1c17` | `#f3eee4` | Primary text and structural strokes |
| `--muted` | `#59544a` | `#bbb3a3` | Secondary labels (WCAG AA ≥ 4.5:1 on all surfaces) |
| `--line` | `#d4cdbd` | `#3d372d` | 1px hairline borders |
| `--vermilion` (`--focus`) | `#b8341f` | `#ef7358` | Single signal accent: active step, divergence, errors, focus ring |

## 2. Type Scale & Numerals

- **Sans**: `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
- **Mono**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **Scale**: `12px` (`text-xs`) / `13px` (`text-[13px]`) / `14px` (`text-sm`, base) / `16px` (`text-[16px]`) / `20px` (`text-[20px]`) / `28px` (`text-[28px]`).
- **Tabular numerals** (`tabular-nums`) on all step counters, frame badges, line numbers, array values/indices, and report counts.
- **Section headers**: `11px` uppercase, `font-semibold`, `tracking-widest`, `text-muted`, with bottom hairline divider.

## 3. Space, Radii & Shadows

- **4px base grid**: panel padding `16px`, section gaps `12–16px`.
- **Radii**: `--radius-control: 8px` for buttons, inputs, chips, and badges; `--radius-plate: 12px` for panels and cards.
- **Shadows**: `--shadow-plate` uses soft layered shadows in light mode and a subtle `1px` top inner hairline in dark mode. No colored glows, blurs, or CSS gradients.

## 4. Layout & Responsive Rules

- **Desktop (`lg+`, `≥ 1024px`)**: `lg:h-dvh lg:overflow-hidden` shell with 4 bands: grouped header, merged controls strip (`Input` drawer toggle + `Guide` left, `PlaybackControls` right), 3-column workspace (`310px` Pseudocode | `minmax(0,1fr)` centered scalable `TraceCanvas` | `340px` `StateInspector` + `WhyPanel` + `HintPanel`) where panels scroll internally, and pinned `EventRail` + `Timeline` footer.
- **Tablet / Narrow (`< 1024px`)**: collapsible Pseudocode and Inspector panels; natural vertical scroll with zero horizontal overflow.
- **Controls**: `min-h-[36px]` minimum target height on primary/secondary buttons and inputs; `2px` `--focus` outline on `:focus-visible`.

## 5. How to Extend

1. Use CSS variables (`bg-[var(--surface-1)]`, `border-line`, `text-ink`, `text-muted`, `text-vermilion`) rather than hard-coded hex or Tailwind palette colors.
2. Keep every animation `<= 200ms` (`opacity` / `transform` only) via `apps/web/src/lib/motion.ts` and gate with `useSafeReducedMotion()`.
3. Never use CSS `linear-`/`radial-`/`conic-` gradients, `backdrop-filter`, or colored box-shadow glows.
4. Preserve all `data-testid`, `aria-label`, `role`, and keyboard shortcuts (`Space`, `ArrowLeft/Right`, `Home/End`, `1–4`, `?`).
