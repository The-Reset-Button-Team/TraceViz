import * as React from "react";
import { COLORS, motionTransition } from "../tokens";
import { arrowHeadPoints, curveBetween, resolvePoint } from "./geometry";
import { stateOpacity, stateTone, toneStroke } from "./styles";
import type { EntityId, Positions, PrimitiveState } from "./types";

export type ArrowProps = {
  id: EntityId;
  /** Both endpoints are entity ids. Used for linked-list `next` pointers. */
  from: EntityId;
  to: EntityId;
  positions: Positions;
  curvature?: number | undefined;
  trimFrom?: number | undefined;
  trimTo?: number | undefined;
  state?: PrimitiveState | undefined;
  reducedMotion?: boolean | undefined;
};

/**
 * A directed arrow between two entities. Reassigning a linked-list pointer
 * changes the `to` entity id; the arrow keeps its own stable id so the
 * transition can be animated by transform/opacity.
 */
export function Arrow(props: ArrowProps): React.ReactElement | null {
  const {
    id,
    from,
    to,
    positions,
    curvature = 0,
    trimFrom = 0,
    trimTo = 0,
    state = "idle",
    reducedMotion,
  } = props;
  const start = resolvePoint(positions, from);
  const end = resolvePoint(positions, to);
  if (start === undefined || end === undefined) {
    return null;
  }
  const tone = stateTone(state);
  const curve = curveBetween(start, end, curvature, trimFrom, trimTo);
  const stroke = state === "idle" ? COLORS.edge : toneStroke(tone);

  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Arrow"
      data-from={from}
      data-to={to}
      data-state={state}
      opacity={stateOpacity(state)}
      style={{ transition: motionTransition(reducedMotion) }}
      role="img"
      aria-label={`arrow from ${from} to ${to}`}
    >
      <path
        d={curve.d}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <polygon points={arrowHeadPoints(curve.end, curve.control, 8)} fill={stroke} />
    </g>
  );
}
