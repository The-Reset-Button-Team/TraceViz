/**
 * Renderer public surface. `src/render` imports only from `src/vta`
 * (types + `stateAt`); it never computes algorithm state.
 */

export * from "./primitives";
export * from "./recipes";
export * from "./templates";
export * from "./lanes";
export * from "./scene-diff";
export { stableStringify, deepEqual } from "./stable";
export {
  COLORS,
  DATA_COLORS,
  dataColor,
  FONT,
  MOTION,
  RADIUS,
  SPACE,
  motionTransition,
} from "./tokens";
