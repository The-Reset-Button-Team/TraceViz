import * as React from "react";
import { COLORS, FONT, RADIUS } from "../tokens";
import { toneStroke, toneText } from "./styles";
import type { EntityId, Tone } from "./types";

export type BadgeProps = {
  id: EntityId;
  /** Centre point. */
  x: number;
  y: number;
  text: string;
  tone?: Tone | undefined;
  ariaLabel?: string | undefined;
};

/**
 * A small hairline pill. Used for truthful labels such as "unreachable".
 * Width is derived from the text so badges align without measuring the DOM.
 */
export function Badge(props: BadgeProps): React.ReactElement {
  const { id, x, y, text, tone = "neutral", ariaLabel } = props;
  const width = Math.max(36, text.length * 6.5 + 16);
  const height = 20;
  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Badge"
      data-tone={tone}
      style={{ transform: `translate(${x - width / 2}px, ${y - height / 2}px)` }}
      role="img"
      aria-label={ariaLabel ?? text}
    >
      <rect
        width={width}
        height={height}
        rx={RADIUS / 2}
        fill={COLORS.surface}
        stroke={toneStroke(tone)}
        strokeWidth={1}
      />
      <text
        x={width / 2}
        y={height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill={toneText(tone)}
        fontFamily={FONT.ui}
        fontSize={11}
      >
        {text}
      </text>
    </g>
  );
}
