import * as React from "react";
import type { Run } from "../../vta/types";
import { stateAt } from "../../vta/snapshot";
import { Label } from "../primitives/Label";
import type { Point } from "../primitives/types";
import { COLORS, RADIUS } from "../tokens";
import { ArrayRow } from "../templates/ArrayRow";
import { Graph } from "../templates/Graph";
import { LinkedList } from "../templates/LinkedList";
import { StackQueue } from "../templates/StackQueue";
import { layoutFor } from "../templates/layout";
import type { LayoutOptions } from "../templates/layout";
import { sceneCount, sceneFromState } from "../templates/scene";
import type { SceneView, TemplateKind } from "../templates/types";

export type LaneName = "baseline" | "challenger";

export type LaneStageProps = {
  lane: LaneName;
  run: Run;
  /** Shared time cursor. Two lanes rendered with the same seq stay in sync. */
  seq: number;
  template: TemplateKind;
  title?: string | undefined;
  reducedMotion?: boolean | undefined;
  /** Optional pre-built scene; otherwise derived from `stateAt(run, seq)`. */
  scene?: SceneView | undefined;
  origin?: Point | undefined;
};

const DEFAULT_ORIGIN: Point = { x: 8, y: 32 };

function renderScene(
  view: SceneView,
  layout: ReturnType<typeof layoutFor>,
  reducedMotion: boolean | undefined,
): React.ReactElement {
  switch (view.kind) {
    case "ArrayRow":
      return (
        <ArrayRow scene={view} layout={layout} reducedMotion={reducedMotion} />
      );
    case "LinkedList":
      return (
        <LinkedList scene={view} layout={layout} reducedMotion={reducedMotion} />
      );
    case "StackQueue":
      return (
        <StackQueue scene={view} layout={layout} reducedMotion={reducedMotion} />
      );
    case "Graph":
      return <Graph scene={view} layout={layout} reducedMotion={reducedMotion} />;
  }
}

/**
 * One run on one rail, drawn from `stateAt(run, seq)`. It owns no timer: the
 * cursor arrives as a prop so a baseline and challenger instance share it.
 * Baseline and challenger are distinguishable without colour (solid vs dashed
 * rail plus the title text).
 */
export function LaneStage(props: LaneStageProps): React.ReactElement {
  const {
    lane,
    run,
    seq,
    template,
    title,
    reducedMotion,
    scene,
    origin,
  } = props;

  const view = scene ?? sceneFromState(template, stateAt(run, seq));
  const stageOrigin = origin ?? DEFAULT_ORIGIN;
  const options: LayoutOptions = { origin: stageOrigin };
  if (view.kind === "StackQueue") {
    options.mode = view.mode;
  }
  const layout = layoutFor(view.kind, sceneCount(view), options);
  const width = Math.max(layout.width + 16, 240);
  const height = Math.max(layout.height + 48, 96);
  const laneTitle = title ?? (lane === "baseline" ? "Baseline" : "Challenger");
  const railStroke = lane === "challenger" ? COLORS.accent : COLORS.border;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${laneTitle} lane, step ${seq}`}
      data-lane={lane}
      data-template={view.kind}
      data-seq={seq}
    >
      <g
        id={`tv-lane-${lane}`}
        data-entity-id={`lane:${lane}`}
        data-primitive="LaneStage"
      >
        <rect
          x={0.5}
          y={0.5}
          width={width - 1}
          height={height - 1}
          rx={RADIUS}
          fill={COLORS.surface}
          stroke={railStroke}
          strokeWidth={1}
          strokeDasharray={lane === "challenger" ? "4 4" : "none"}
        />
        <Label
          id={`lane-title:${lane}`}
          x={10}
          y={16}
          text={laneTitle}
          anchor="start"
          mono
        />
        {renderScene(view, layout, reducedMotion)}
      </g>
    </svg>
  );
}
