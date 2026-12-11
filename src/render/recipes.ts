import type { EventType } from "../vta/types";
import type { PrimitiveState } from "./primitives/types";

/**
 * Event -> animation recipe. This is the single data table; no scene
 * hand-writes its own animation. Only `transform` and `opacity` are animated
 * (docs/DESIGN.md section 4). Reduced motion jumps to the end state and keeps
 * the highlight.
 */

export type AnimatedProperty = "transform" | "opacity";

export type RecipeKind =
  | "none"
  | "lift"
  | "arc"
  | "pulse"
  | "fade"
  | "shift"
  | "reassign";

export type Recipe = {
  readonly kind: RecipeKind;
  readonly properties: readonly AnimatedProperty[];
  readonly durationMs: number;
  readonly easing: string;
  readonly liftPx: number;
  readonly arc: { readonly amplitude: number; readonly sweep: number };
  readonly pulse: { readonly from: number; readonly to: number };
  readonly opacity: { readonly from: number; readonly to: number };
};

type RecipeOverrides = Partial<Omit<Recipe, "properties">> & {
  readonly properties?: readonly AnimatedProperty[];
};

const EASING = "cubic-bezier(0.2, 0, 0, 1)";
const BASE_DURATION_MS = 220;

function recipe(overrides: RecipeOverrides): Recipe {
  return {
    kind: overrides.kind ?? "none",
    properties: overrides.properties ?? ["transform", "opacity"],
    durationMs: overrides.durationMs ?? BASE_DURATION_MS,
    easing: overrides.easing ?? EASING,
    liftPx: overrides.liftPx ?? 0,
    arc: overrides.arc ?? { amplitude: 0, sweep: 0 },
    pulse: overrides.pulse ?? { from: 1, to: 1 },
    opacity: overrides.opacity ?? { from: 1, to: 1 },
  };
}

export const RECIPES: Readonly<Record<EventType, Recipe>> = {
  // arrays
  compare: recipe({ kind: "lift", liftPx: 6 }),
  swap: recipe({
    kind: "arc",
    arc: { amplitude: 14, sweep: 1 },
    durationMs: 320,
  }),
  read: recipe({ kind: "lift", liftPx: 3 }),
  write: recipe({ kind: "pulse", pulse: { from: 0.45, to: 1 } }),
  mark_sorted: recipe({
    kind: "fade",
    properties: ["opacity"],
    opacity: { from: 0.6, to: 1 },
  }),
  set_range: recipe({ kind: "pulse", pulse: { from: 0.35, to: 1 } }),
  probe: recipe({ kind: "pulse", pulse: { from: 0.4, to: 1 } }),
  found: recipe({ kind: "pulse", pulse: { from: 0.4, to: 1 } }),
  not_found: recipe({
    kind: "fade",
    properties: ["opacity"],
    opacity: { from: 0.5, to: 1 },
  }),
  // graph
  enqueue: recipe({ kind: "shift" }),
  dequeue: recipe({ kind: "shift" }),
  visit: recipe({ kind: "pulse", pulse: { from: 0.4, to: 1 } }),
  discover: recipe({ kind: "pulse", pulse: { from: 0.5, to: 1 } }),
  // run mechanics
  checkpoint: recipe({ kind: "none", properties: [] }),
  call: recipe({ kind: "shift" }),
  return: recipe({ kind: "shift" }),
  // linked list
  alloc: recipe({ kind: "fade", opacity: { from: 0, to: 1 } }),
  set_next: recipe({ kind: "reassign" }),
  set_head: recipe({ kind: "reassign" }),
  read_next: recipe({ kind: "lift", liftPx: 3 }),
  read_value: recipe({ kind: "lift", liftPx: 3 }),
  // stack / queue
  push: recipe({ kind: "shift" }),
  pop: recipe({ kind: "shift" }),
};

export function recipeFor(type: EventType): Recipe {
  return RECIPES[type];
}

/** True when the recipe animates at least one property. */
export function hasMotion(recipe: Recipe): boolean {
  return recipe.properties.length > 0 && recipe.kind !== "none";
}

/**
 * Presentation state for the entities an event operates on. This is the
 * event -> highlight half of the same data table as `RECIPES`: a scene maps
 * `state.active` (or the event payload's operands) to one of these states and
 * never re-derives algorithm state.
 */
export type EventHighlight = {
  readonly state: PrimitiveState;
  readonly label: string;
};

const HIGHLIGHTS: Readonly<Partial<Record<EventType, EventHighlight>>> = {
  compare: { state: "compare", label: "compare" },
  swap: { state: "swap", label: "swap" },
  read: { state: "active", label: "read" },
  write: { state: "active", label: "write" },
  probe: { state: "active", label: "probe" },
  found: { state: "found", label: "found" },
  visit: { state: "visit", label: "visit" },
  enqueue: { state: "active", label: "enqueue" },
  dequeue: { state: "active", label: "dequeue" },
  push: { state: "active", label: "push" },
  pop: { state: "active", label: "pop" },
};

const DEFAULT_HIGHLIGHT: EventHighlight = {
  state: "active",
  label: "operand",
};

export function highlightFor(type: EventType | undefined): EventHighlight {
  return type === undefined ? DEFAULT_HIGHLIGHT : (HIGHLIGHTS[type] ?? DEFAULT_HIGHLIGHT);
}
