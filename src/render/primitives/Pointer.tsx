import * as React from "react";
import { FONT, motionTransition } from "../tokens";
import { resolvePoint } from "./geometry";
import { stateOpacity, stateTone, toneText } from "./styles";
import type { EntityId, Positions, PrimitiveState } from "./types";

export type PointerProps = {
  id: EntityId;
  /** The entity this pointer refers to (array cell, list node, ...). */
  target: EntityId;
  positions: Positions;
  label: string;
  state?: PrimitiveState | undefined;
  /** Gap between the arrow tip and the target anchor. */
  offset?: number | undefined;
  reducedMotion?: boolean | undefined;
};

/**
 * A named pointer (`i`, `j`, `head`, ...) anchored to an entity id. Its own id
 * is stable across frames; only the `target` (and thus placement) changes.
 */
export function Pointer(props: PointerProps): React.ReactElement | null {
  const {
    id,
    target,
    positions,
    label,
    state = "active",
    offset = 22,
    reducedMotion,
  } = props;
  const anchor = resolvePoint(positions, target);
  if (anchor === undefined) {
    return null;
  }
  const tone = stateTone(state);
  const color = toneText(tone);

  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Pointer"
      data-target={target}
      data-state={state}
      opacity={stateOpacity(state)}
      style={{
        transform: `translate(${anchor.x}px, ${anchor.y - offset}px)`,
        transition: motionTransition(reducedMotion),
      }}
      role="img"
      aria-label={`pointer ${label} at ${target}`}
    >
      <path d="M -6 -8 L 6 -8 L 0 0 Z" fill={color} />
      <text
        x={0}
        y={-12}
        textAnchor="middle"
        fill={color}
        fontFamily={FONT.mono}
        fontSize={12}
      >
        {label}
      </text>
    </g>
  );
}
