import * as React from "react";
import { COLORS, FONT, RADIUS, motionTransition } from "../tokens";
import {
  stateOpacity,
  stateStrokeWidth,
  stateTone,
  toneStroke,
  toneText,
} from "./styles";
import type { EntityId, PrimitiveState } from "./types";

export type CellProps = {
  id: EntityId;
  /** Top-left corner. */
  x: number;
  y: number;
  value: number | string | null;
  width?: number | undefined;
  height?: number | undefined;
  index?: number | undefined;
  state?: PrimitiveState | undefined;
  reducedMotion?: boolean | undefined;
  ariaLabel?: string | undefined;
};

/** A single array/buffer cell. Defined once; instanced by props. */
export function Cell(props: CellProps): React.ReactElement {
  const {
    id,
    x,
    y,
    value,
    width = 36,
    height = 36,
    index,
    state = "idle",
    reducedMotion,
    ariaLabel,
  } = props;
  const tone = stateTone(state);
  const display = value === null ? "" : String(value);
  const label =
    ariaLabel ??
    (index === undefined
      ? `value ${display === "" ? "empty" : display}`
      : `index ${index}, value ${display === "" ? "empty" : display}`);

  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Cell"
      data-state={state}
      opacity={stateOpacity(state)}
      style={{
        transform: `translate(${x}px, ${y}px)`,
        transition: motionTransition(reducedMotion),
      }}
      role="img"
      aria-label={label}
    >
      <rect
        width={width}
        height={height}
        rx={RADIUS / 2}
        fill={COLORS.surface}
        stroke={toneStroke(tone)}
        strokeWidth={stateStrokeWidth(state)}
      />
      <text
        x={width / 2}
        y={height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill={toneText(tone)}
        fontFamily={FONT.mono}
        fontSize={14}
      >
        {display}
      </text>
      {index === undefined ? null : (
        <text
          x={width / 2}
          y={-6}
          textAnchor="middle"
          fill={COLORS.textMuted}
          fontFamily={FONT.mono}
          fontSize={10}
        >
          {index}
        </text>
      )}
    </g>
  );
}
