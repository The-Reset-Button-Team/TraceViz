import { useReducedMotion } from "motion/react";

/**
 * Shared motion presets enforcing <= 200ms interruptible transitions
 * and zero decorative motion when prefers-reduced-motion is active.
 */
export const MOTION_DURATION_S = 0.16;

export function useSafeReducedMotion(): boolean {
  return Boolean(useReducedMotion());
}

export function transitionFor(reduced: boolean, duration = MOTION_DURATION_S) {
  if (reduced) {
    return { duration: 0 };
  }
  return {
    duration: Math.min(duration, 0.2),
    ease: [0.22, 1, 0.36, 1] as const,
  };
}
