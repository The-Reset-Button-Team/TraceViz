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

export type NodeShape = "circle" | "box";

export type NodeProps = {
  id: EntityId;
  /** Centre point for both shapes. */
  x: number;
  y: number;
  value: number | string | null;
  shape?: NodeShape | undefined;
  width?: number | undefined;
  height?: number | undefined;
  state?: PrimitiveState | undefined;
  reducedMotion?: boolean | undefined;
  ariaLabel?: string | undefined;
};

/** A graph vertex or linked-list node. Centre-anchored. */
export function Node(props: NodeProps): React.ReactElement {
  const {
    id,
    x,
    y,
    value,
    shape = "box",
    width = 56,
    height = 36,
    state = "idle",
    reducedMotion,
    ariaLabel,
  } = props;
  const tone = stateTone(state);
  const display = value === null ? "" : String(value);
  const label = ariaLabel ?? `node ${display === "" ? id : display}`;
  const strokeWidth = stateStrokeWidth(state);

  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Node"
      data-shape={shape}
      data-state={state}
      transform={`translate(${x} ${y})`}
      opacity={stateOpacity(state)}
      style={{ transition: motionTransition(reducedMotion) }}
      role="img"
      aria-label={label}
    >
      {shape === "circle" ? (
        <circle
          r={width / 2}
          fill={COLORS.surface}
          stroke={toneStroke(tone)}
          strokeWidth={strokeWidth}
        />
      ) : (
        <rect
          x={-width / 2}
          y={-height / 2}
          width={width}
          height={height}
          rx={RADIUS / 2}
          fill={COLORS.surface}
          stroke={toneStroke(tone)}
          strokeWidth={strokeWidth}
        />
      )}
      <text
        x={0}
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fill={toneText(tone)}
        fontFamily={FONT.mono}
        fontSize={14}
      >
        {display}
      </text>
    </g>
  );
}
