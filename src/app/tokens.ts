/**
 * TypeScript token surface. Numeric geometry and semantic aliases for code
 * that cannot express a CSS custom property (SVG maths, timers). Raw colour
 * values live only in tokens.css.
 */

export const color = {
  surface: "var(--surface)",
  surfaceSubtle: "var(--surface-subtle)",
  surfacePressed: "var(--surface-pressed)",
  border: "var(--border)",
  borderStrong: "var(--border-strong)",
  text: "var(--text)",
  textMuted: "var(--text-muted)",
  accent: "var(--accent)",
  accentStrong: "var(--accent-strong)",
  accentWeak: "var(--accent-weak)",
  danger: "var(--danger)",
  dangerStrong: "var(--danger-strong)",
  dangerWeak: "var(--danger-weak)",
  success: "var(--success)",
  successStrong: "var(--success-strong)",
  successWeak: "var(--success-weak)",
} as const;

export const font = {
  ui: "var(--font-ui)",
  mono: "var(--font-mono)",
} as const;

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 24,
} as const;

/** 4px base, 8px layout steps. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  small: 4,
  base: 8,
} as const;

export const motion = {
  fastMs: 120,
  baseMs: 220,
  slowMs: 450,
  splitMs: 600,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

export const layout = {
  topbarHeight: 56,
  editorWidth: 380,
  inspectorWidth: 320,
  timelineHeight: 84,
} as const;
