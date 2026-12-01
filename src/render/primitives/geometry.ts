import type { EntityId, Point, Positions } from "./types";

/** Stable entity ids: `kind:key`. Used as React keys and edge anchors. */
export function makeEntityId(kind: string, key: string | number): EntityId {
  return `${kind}:${key}`;
}

/**
 * Resolve an entity id to its anchor point. Return `undefined` when the entity
 * is absent; callers render nothing rather than guessing a coordinate.
 */
export function resolvePoint(
  positions: Positions,
  id: EntityId,
): Point | undefined {
  return positions[id];
}

function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** Pull an endpoint toward the other end by `amount` px. */
export function trim(from: Point, to: Point, amount: number): Point {
  if (amount <= 0) {
    return from;
  }
  const length = distance(from, to);
  if (length === 0) {
    return from;
  }
  const ratio = Math.min(amount, length) / length;
  return {
    x: from.x + (to.x - from.x) * ratio,
    y: from.y + (to.y - from.y) * ratio,
  };
}

function perpendicular(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { x: 0, y: 0 };
  }
  return { x: -dy / length, y: dx / length };
}

type Curve = {
  readonly d: string;
  readonly control: Point;
  readonly end: Point;
};

/**
 * Build a quadratic path between two already-resolved points. `curvature` is a
 * perpendicular offset in px (0 = straight line).
 */
export function curveBetween(
  from: Point,
  to: Point,
  curvature: number,
  trimFrom: number,
  trimTo: number,
): Curve {
  const start = trim(from, to, trimFrom);
  const end = trim(to, from, trimTo);
  if (curvature === 0) {
    return {
      d: `M ${round(start.x)} ${round(start.y)} L ${round(end.x)} ${round(end.y)}`,
      control: start,
      end,
    };
  }
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const normal = perpendicular(start, end);
  const control = {
    x: mid.x + normal.x * curvature,
    y: mid.y + normal.y * curvature,
  };
  return {
    d: `M ${round(start.x)} ${round(start.y)} Q ${round(control.x)} ${round(control.y)} ${round(end.x)} ${round(end.y)}`,
    control,
    end,
  };
}

/**
 * A filled triangular arrow head at `tip`, pointing away from `control`.
 * Returned as an SVG polygon `points` string.
 */
export function arrowHeadPoints(tip: Point, control: Point, size = 7): string {
  const dx = tip.x - control.x;
  const dy = tip.y - control.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const baseX = tip.x - ux * size;
  const baseY = tip.y - uy * size;
  const half = size * 0.55;
  const left = { x: baseX - uy * half, y: baseY + ux * half };
  const right = { x: baseX + uy * half, y: baseY - ux * half };
  return `${round(tip.x)},${round(tip.y)} ${round(left.x)},${round(left.y)} ${round(right.x)},${round(right.y)}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
