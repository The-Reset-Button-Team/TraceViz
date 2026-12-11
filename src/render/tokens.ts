/**
 * Renderer token surface.
 *
 * Stage-ui owns the concrete values in `src/app/tokens.*`. `src/render` must
 * never hard-code a colour; it references these semantic CSS custom properties
 * only. Keep this list in sync with the token contract in docs/DESIGN.md.
 */

export const COLORS = {
  surface: "var(--surface)",
  surfaceSubtle: "var(--surface-subtle)",
  text: "var(--text)",
  textMuted: "var(--text-muted)",
  border: "var(--border)",
  /** Idle structural edges: `--border` is too faint for a 1.25:1 line. */
  edge: "var(--text-muted)",
  accent: "var(--accent)",
  accentStrong: "var(--accent-strong)",
  danger: "var(--danger)",
  dangerStrong: "var(--danger-strong)",
  success: "var(--success)",
  successStrong: "var(--success-strong)",
} as const;

/**
 * Categorical identity colours (golden-angle hue steps). These say "which
 * transaction/process", never "correct" or "wrong". Labels remain mandatory.
 */
export const DATA_COLORS = [
  "var(--data-1)",
  "var(--data-2)",
  "var(--data-3)",
  "var(--data-4)",
  "var(--data-5)",
] as const;

export function dataColor(index: number): string {
  const safe = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return DATA_COLORS[safe % DATA_COLORS.length] ?? DATA_COLORS[0];
}

export const FONT = {
  ui: "var(--font-ui, Inter, system-ui, sans-serif)",
  mono: "var(--font-mono, 'JetBrains Mono', ui-monospace, monospace)",
} as const;

/** 4px base, 8px layout steps (docs/DESIGN.md). */
export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const RADIUS = 8;

export const MOTION = {
  durationMs: 220,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
  splitDurationMs: 600,
} as const;

/**
 * Animate `transform` and `opacity` only (docs/DESIGN.md section 4).
 * Returning "none" is the reduced-motion jump-to-end behaviour; callers keep
 * the highlight state so meaning is never lost.
 */
export function motionTransition(
  reducedMotion: boolean | undefined,
  durationMs: number = MOTION.durationMs,
): string {
  if (reducedMotion === true) {
    return "none";
  }
  const scaled = `calc(var(--motion-scale, 1) * ${durationMs}ms)`;
  return `transform ${scaled} ${MOTION.easing}, opacity ${scaled} ${MOTION.easing}`;
}
