import * as React from "react";
import { Label } from "../primitives/Label";
import { makeEntityId, resolvePoint } from "../primitives/geometry";
import { stateTone, toneStroke } from "../primitives/styles";
import type { EntityId, PrimitiveState } from "../primitives/types";
import { motionTransition } from "../tokens";
import type { Layout } from "./layout";

export type RangeBracketProps = {
  id: EntityId;
  low: number;
  high: number;
  layout: Layout;
  label?: string | undefined;
  state?: PrimitiveState | undefined;
  reducedMotion?: boolean | undefined;
};

/**
 * A bracket over an array range, e.g. the current merge or binary-search
 * window. The range comes from a `call` event payload; positions come from the
 * ArrayRow layout by cell entity id.
 */
export function RangeBracket(props: RangeBracketProps): React.ReactElement | null {
  const {
    id,
    low,
    high,
    layout,
    label,
    state = "active",
    reducedMotion,
  } = props;
  if (high < low) {
    return null;
  }
  const start = resolvePoint(layout.positions, makeEntityId("cell", low));
  const end = resolvePoint(layout.positions, makeEntityId("cell", high));
  if (start === undefined || end === undefined) {
    return null;
  }
  const y = start.y - layout.item.height / 2 - 10;
  const mid = (start.x + end.x) / 2;
  const tone = stateTone(state);
  const stroke = toneStroke(tone);

  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="RangeBracket"
      data-range={`${low}..${high}`}
      data-state={state}
      style={{ transition: motionTransition(reducedMotion) }}
      role="img"
      aria-label={label ?? `range ${low} to ${high}`}
    >
      <path
        d={`M ${start.x} ${y + 6} L ${start.x} ${y} L ${end.x} ${y} L ${end.x} ${y + 6}`}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      {label === undefined ? null : (
        <Label
          id={makeEntityId("range-label", id)}
          x={mid}
          y={y - 8}
          text={label}
          tone={tone}
          mono
          fontSize={10}
        />
      )}
    </g>
  );
}
