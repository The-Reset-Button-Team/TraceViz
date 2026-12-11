# UI Upgrade Guide (`enhanceui`)

Presentation-only UI/UX upgrade using free copy-paste [Aceternity UI](https://ui.aceternity.com/components) components adapted for React 19, Vite, and Tailwind CSS 4, while strictly preserving `docs/DESIGN.md` and TraceViz's replay-verified invariants.

## 1. Component Map

| Screen / Area | Component | Source |
|---|---|---|
| Mode Switcher | `AnimatedTabs` (`ui/animated-tabs.tsx`) | Aceternity Tabs |
| Playback Toolbar | `AnimatedTooltip` (`ui/animated-tooltip.tsx`), `MovingBorderButton` (`ui/moving-border.tsx`) | Aceternity Animated Tooltip, Moving Border |
| Shortcut Cheat Sheet & Help | `AnimatedModal` (`ui/animated-modal.tsx`), `ShortcutModal.tsx` | Aceternity Animated Modal |
| Playback Panels & Canvas | `CardSpotlight` (`ui/card-spotlight.tsx`), `GridBackground` (`ui/grid-background.tsx`), `MultiStepLoader` (`ui/multi-step-loader.tsx`) | Aceternity Card Spotlight, Grid/Dot Backgrounds, Multi Step Loader |
| State Inspector & Why/Why-not | `CodeBlock` (`ui/code-block.tsx`), `ExpandableCard` (`ui/expandable-card.tsx`) | Aceternity Code Block, Expandable Card |
| Practice Modes | `StatefulButton` (`ui/stateful-button.tsx`) | Aceternity Stateful Button |
| Home / Algorithm Picker (lazy) | `HomeView.tsx`, `BentoGrid`, `CardHoverEffect`, `FlipWords`, `TextGenerateEffect` | Aceternity Bento Grid, Card Hover Effect, Flip Words, Text Generate Effect |
| Study Mode & Classes | `StickyBanner` (`ui/sticky-banner.tsx`), `BentoGrid` | Aceternity Sticky Banner, Bento Grid |

## 2. Design Decisions (`docs/DESIGN.md` Alignment)

- **Material & Color**: All gradients, neon glows (`0 0 Npx` shadows), and `backdrop-filter` glassmorphism were stripped from Aceternity snippets. Every surface uses `--paper`, `--paper-raised`, `--ink`, `--muted`, `--line`, and `--vermilion`.
- **Grid & Dot Backgrounds**: Implemented via inline SVG `<pattern>` instead of CSS `radial-gradient`/`linear-gradient` to honor `DESIGN.md` §5.
- **Motion**: All transitions are `<= 200ms`, interruptible, and disabled via `useSafeReducedMotion()` (`motion/react` `useReducedMotion()`) and `@media (prefers-reduced-motion: reduce)`.
- **Lazy Loading**: `HomeView` (with `FlipWords`, `TextGenerateEffect`, `CardHoverEffect`) is code-split with `React.lazy()` so decorative landing components do not enter the main playback bundle.

## 3. What We Chose NOT to Use (and Why)

- **Webcam Pixel Grid, 3D Globe / World Map**: Irrelevant, heavy WebGL/camera privacy risks.
- **Cloud / Dither Shaders, ASCII Art, Pixelated Canvas, Chromatic Image**: Hurt legibility and performance on trace playback pages.
- **Vortex, Wavy Background, Aurora, Background Beams, Meteors, Shooting Stars, Lamp**: Distracting and break WCAG AA contrast.
- **Keyboard (sound effects), Macbook/Container Scroll, Hero Parallax**: Marketing-only or noisy.
- **All Pro / all-access blocks, templates, and pages**: Excluded by licence rule.

## 4. How to Add a New Aceternity Component Safely

1. Pick only a **free** component from `https://ui.aceternity.com/components`.
2. Copy into `apps/web/src/components/ui/<name>.tsx`:
   - Remove `"use client"`.
   - Replace `framer-motion` with `motion/react`.
   - Replace `next/image` / `next/link` with `<img>` / `<a>`.
   - Strip all gradients, `backdrop-filter`, and colored shadows; map to `--paper`, `--ink`, `--line`, `--vermilion`.
   - Gate animations with `useSafeReducedMotion()` and `transitionFor()`.
3. Log the component, source URL, and licence in `THIRD_PARTY_UI.md`.
4. Run `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build:web`, and `corepack pnpm test:e2e`.
