/** Shared primitive contracts. Every entity carries a stable string identity. */

export type EntityId = string;

export type Point = { readonly x: number; readonly y: number };

/** Entity id -> anchor point. Edges and arrows resolve coordinates from here. */
export type Positions = Readonly<Record<EntityId, Point>>;

/**
 * Visual state. Presentation only: it is derived from the trace by the caller,
 * never computed inside a primitive.
 */
export type PrimitiveState =
  | "idle"
  | "active"
  | "compare"
  | "swap"
  | "visit"
  | "sorted"
  | "found"
  | "unreachable"
  | "dimmed";

export type Tone = "neutral" | "accent" | "danger" | "success";
