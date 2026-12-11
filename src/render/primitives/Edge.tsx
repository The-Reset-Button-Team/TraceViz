import * as React from "react";
import { COLORS, motionTransition } from "../tokens";
import { arrowHeadPoints, curveBetween, resolvePoint } from "./geometry";
import { stateOpacity, stateTone, toneStroke } from "./styles";
import type { EntityId, Positions, PrimitiveState } from "./types";

export type EdgeProps = {
  id: EntityId;
  /** Endpoints are entity ids, never raw coordinates. */
  from: EntityId;
  to: EntityId;
  positions: Positions;
  directed?: boolean | undefined;
  curvature?: number | undefined;
  trimFrom?: number | undefined;
  trimTo?: number | undefined;
  state?: PrimitiveState | undefined;
  reducedMotion?: boolean | undefined;
};

/**
 * A graph edge. Coordinates are resolved from entity ids so edges keep their
 * identity when layout changes.
 */
export function Edge(props: EdgeProps): React.ReactElement | null {
  const {
    id,
    from,
    to,
    positions,
    directed = false,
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
  // Idle graph edges use the edge token: `--border` is a hairline surface
  // divider (1.25:1), too faint to read as a connection. Node strokes keep it.
  const stroke = state === "idle" ? COLORS.edge : toneStroke(tone);

  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Edge"
      data-from={from}
      data-to={to}
      data-state={state}
      opacity={stateOpacity(state)}
      style={{ transition: motionTransition(reducedMotion) }}
      role="img"
      aria-label={`edge from ${from} to ${to}`}
    >
      <path
        d={curve.d}
        fill="none"
        stroke={stroke}
        strokeWidth={state === "idle" ? 1 : 2}
        strokeLinecap="round"
      />
      {directed ? (
        <polygon
          points={arrowHeadPoints(curve.end, curve.control)}
          fill={stroke}
        />
      ) : null}
    </g>
  );
}
