import { COLORS } from "../tokens";
import type { PrimitiveState, Tone } from "./types";

/** Map a visual state to a semantic tone. Colour is never the only signal. */
export function stateTone(state: PrimitiveState): Tone {
  switch (state) {
    case "active":
    case "compare":
    case "swap":
    case "visit":
      return "accent";
    case "sorted":
    case "found":
      return "success";
    case "unreachable":
      return "danger";
    case "dimmed":
    case "idle":
      return "neutral";
  }
}

export function toneStroke(tone: Tone): string {
  switch (tone) {
    case "accent":
      return COLORS.accent;
    case "danger":
      return COLORS.danger;
    case "success":
      return COLORS.success;
    case "neutral":
      return COLORS.border;
  }
}

/**
 * Text tones use the `*-strong` variants: base accent/danger/success are tuned
 * for strokes and fall below AA contrast as small SVG text.
 */
export function toneText(tone: Tone): string {
  switch (tone) {
    case "accent":
      return COLORS.accentStrong;
    case "danger":
      return COLORS.dangerStrong;
    case "success":
      return COLORS.successStrong;
    case "neutral":
      return COLORS.text;
  }
}

export function stateOpacity(state: PrimitiveState): number {
  return state === "dimmed" || state === "unreachable" ? 0.45 : 1;
}

/** Idle entities get a hairline; highlighted entities get a 2px rule. */
export function stateStrokeWidth(state: PrimitiveState): number {
  return state === "idle" ? 1 : 2;
}
