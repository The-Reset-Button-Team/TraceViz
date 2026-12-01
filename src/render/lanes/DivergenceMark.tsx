import * as React from "react";
import { Label } from "../primitives/Label";
import { COLORS } from "../tokens";

export type DivergenceMarkProps = {
  /** From `firstDivergence`; null means the lanes stay identical. */
  divergenceSeq: number | null;
  /** Total events on the longer lane, used to place the mark. */
  eventCount: number;
  width?: number | undefined;
  height?: number | undefined;
  label?: string | undefined;
};

/**
 * The split point between the two lane timelines: a single hairline plus a
 * truthful label. Placed by seq ratio; renders no mark when lanes are
 * identical.
 */
export function DivergenceMark(props: DivergenceMarkProps): React.ReactElement {
  const {
    divergenceSeq,
    eventCount,
    width = 480,
    height = 120,
    label,
  } = props;

  if (divergenceSeq === null) {
    return (
      <g
        id="tv-divergence"
        data-entity-id="divergence"
        data-primitive="DivergenceMark"
        data-diverged="false"
      >
        <Label
          id="divergence-label"
          x={width / 2}
          y={height / 2}
          text={label ?? "lanes identical"}
          mono
        />
      </g>
    );
  }

  const ratio =
    eventCount <= 0 ? 0 : Math.min(1, Math.max(0, divergenceSeq / eventCount));
  const x = ratio * width;

  return (
    <g
      id="tv-divergence"
      data-entity-id="divergence"
      data-primitive="DivergenceMark"
      data-diverged="true"
      data-divergence-seq={divergenceSeq}
    >
      <line
        x1={x}
        y1={0}
        x2={x}
        y2={height}
        stroke={COLORS.accent}
        strokeWidth={1}
        strokeDasharray="4 4"
      />
      <Label
        id="divergence-label"
        x={x + 6}
        y={12}
        text={label ?? `split at step ${divergenceSeq}`}
        anchor="start"
        tone="accent"
        mono
        fontSize={10}
      />
    </g>
  );
}
