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

export type BarProps = {
  id: EntityId;
  /** Top-left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string | undefined;
  state?: PrimitiveState | undefined;
  reducedMotion?: boolean | undefined;
  ariaLabel?: string | undefined;
};

/**
 * A horizontal span with identity (Gantt slices, page-load strips). Defined
 * once so the scheduler and paging templates do not hand-draw rectangles.
 */
export function Bar(props: BarProps): React.ReactElement {
  const {
    id,
    x,
    y,
    width,
    height,
    label = "",
    state = "idle",
    reducedMotion,
    ariaLabel,
  } = props;
  const tone = stateTone(state);
  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Bar"
      data-state={state}
      transform={`translate(${x} ${y})`}
      opacity={stateOpacity(state)}
      style={{ transition: motionTransition(reducedMotion) }}
      role="img"
      aria-label={ariaLabel ?? label}
    >
      <rect
        width={width}
        height={height}
        rx={Math.min(RADIUS / 2, height / 2)}
        fill={state === "idle" ? COLORS.surfaceSubtle : COLORS.surface}
        stroke={toneStroke(tone)}
        strokeWidth={stateStrokeWidth(state)}
      />
      {label === "" || width < 18 ? null : (
        <text
          x={width / 2}
          y={height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={toneText(tone)}
          fontFamily={FONT.mono}
          fontSize={Math.max(9, Math.min(12, height * 0.45))}
        >
          {label}
        </text>
      )}
    </g>
  );
}
