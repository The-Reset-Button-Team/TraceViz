import * as React from "react";
import { COLORS, FONT, MOTION, RADIUS, motionTransition } from "../tokens";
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
  /** Optional categorical identity colour (golden-angle data palette). */
  color?: string | undefined;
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
    color,
    reducedMotion,
    ariaLabel,
  } = props;
  const tone = stateTone(state);
  const stroke = color ?? toneStroke(tone);
  const ink = color ?? toneText(tone);
  const widthTransition =
    reducedMotion === true
      ? "none"
      : `width calc(var(--motion-scale, 1) * ${MOTION.durationMs}ms) ${MOTION.easing}`;
  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Bar"
      data-state={state}
      opacity={stateOpacity(state)}
      style={{
        transform: `translate(${x}px, ${y}px)`,
        transition: motionTransition(reducedMotion),
      }}
      role="img"
      aria-label={ariaLabel ?? label}
    >
      <rect
        width={width}
        height={height}
        rx={Math.min(RADIUS / 2, height / 2)}
        fill={state === "idle" ? COLORS.surfaceSubtle : COLORS.surface}
        stroke={stroke}
        strokeWidth={stateStrokeWidth(state)}
        style={{ width: `${width}px`, transition: widthTransition }}
      />
      {label === "" || width < 18 ? null : (
        <text
          x={width / 2}
          y={height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={ink}
          fontFamily={FONT.mono}
          fontSize={Math.max(9, Math.min(12, height * 0.45))}
        >
          {label}
        </text>
      )}
    </g>
  );
}
