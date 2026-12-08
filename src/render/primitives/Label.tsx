import * as React from "react";
import { FONT } from "../tokens";
import { toneText } from "./styles";
import type { EntityId, Tone } from "./types";

export type LabelProps = {
  id: EntityId;
  x: number;
  y: number;
  text: string;
  tone?: Tone | undefined;
  anchor?: "start" | "middle" | "end" | undefined;
  mono?: boolean | undefined;
  fontSize?: number | undefined;
};

/** Plain text at a point. No boxes, no decoration. */
export function Label(props: LabelProps): React.ReactElement {
  const {
    id,
    x,
    y,
    text,
    tone = "neutral",
    anchor = "middle",
    mono = false,
    fontSize = 12,
  } = props;
  return (
    <g
      id={`tv-${id}`}
      data-entity-id={id}
      data-primitive="Label"
      style={{ transform: `translate(${x}px, ${y}px)` }}
    >
      <text
        x={0}
        y={0}
        textAnchor={anchor}
        dominantBaseline="central"
        fill={toneText(tone)}
        fontFamily={mono ? FONT.mono : FONT.ui}
        fontSize={fontSize}
      >
        {text}
      </text>
    </g>
  );
}
