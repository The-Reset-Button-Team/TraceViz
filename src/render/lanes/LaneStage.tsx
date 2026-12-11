import * as React from "react";
import type { Run, TraceEvent } from "../../vta/types";
import { stateAt } from "../../vta/snapshot";
import { Label } from "../primitives/Label";
import type { Point } from "../primitives/types";
import { recipeFor } from "../recipes";
import { COLORS, RADIUS } from "../tokens";
import { ArrayRow } from "../templates/ArrayRow";
import { BTree } from "../templates/BTree";
import { Graph } from "../templates/Graph";
import { LinkedList } from "../templates/LinkedList";
import { Paging } from "../templates/Paging";
import { Scheduler } from "../templates/Scheduler";
import { StackQueue } from "../templates/StackQueue";
import { Transactions } from "../templates/Transactions";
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
  /** Optional current event; otherwise derived from `run.events[seq - 1]`. */
  event?: TraceEvent | undefined;
  origin?: Point | undefined;
};

/**
 * Scene origin sits below the lane title (and below the cell index row) so the
 * two never collide.
 */
const DEFAULT_ORIGIN: Point = { x: 8, y: 40 };

function renderScene(
  view: SceneView,
  layout: ReturnType<typeof layoutFor>,
  reducedMotion: boolean | undefined,
  center: Point,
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
        <StackQueue
          scene={view}
          layout={layout}
          reducedMotion={reducedMotion}
          center={center}
        />
      );
    case "Graph":
      return <Graph scene={view} layout={layout} reducedMotion={reducedMotion} />;
    case "Scheduler":
      return (
        <Scheduler scene={view} layout={layout} reducedMotion={reducedMotion} />
      );
    case "Paging":
      return <Paging scene={view} layout={layout} reducedMotion={reducedMotion} />;
    case "BTree":
      return <BTree scene={view} layout={layout} reducedMotion={reducedMotion} />;
    case "Transactions":
      return (
        <Transactions
          scene={view}
          layout={layout}
          reducedMotion={reducedMotion}
        />
      );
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
    event,
    origin,
  } = props;

  // The cursor is a state index: `stateAt(run, seq)` is the state after the
  // first `seq` events, so the event that produced it is `events[seq - 1]`.
  const currentEvent =
    event ?? (seq > 0 ? run.events[seq - 1] : undefined);
  const rawView =
    scene ?? sceneFromState(template, stateAt(run, seq), currentEvent);
  // While a list operation is in progress (e.g. reversing), nodes beyond the
  // current head are temporarily detached, not lost. Reserve the danger
  // "unreachable" badge for the final state; during the run they are dimmed.
  const view =
    rawView.kind === "LinkedList" && seq < run.events.length
      ? {
          ...rawView,
          nodes: rawView.nodes.map((node) =>
            node.unreachable
              ? { ...node, unreachable: false, state: "dimmed" as const }
              : node,
          ),
        }
      : rawView;
  const recipe =
    currentEvent === undefined ? undefined : recipeFor(currentEvent.type);
  const stageOrigin = origin ?? DEFAULT_ORIGIN;
  const options: LayoutOptions = { origin: stageOrigin };
  if (view.kind === "StackQueue") {
    options.mode = view.mode;
  }
  const layout = layoutFor(view.kind, sceneCount(view), options);
  // Linked lists draw a trailing "null" terminator after the last node; keep
  // room for it so the label is not clipped by the lane edge.
  const horizontalPadding = view.kind === "LinkedList" ? 48 : 16;
  const width = Math.max(layout.width + horizontalPadding, 240);
  const height = Math.max(layout.height + 48, 96);
  const laneTitle = title ?? (lane === "baseline" ? "Baseline" : "Challenger");
  const railStroke = lane === "challenger" ? COLORS.accent : COLORS.border;
  // Dashboard templates (scheduler, paging, tree) are wider than a lane. Let
  // the SVG scale to its container instead of clipping the right half.
  const fluid =
    view.kind === "Scheduler" ||
    view.kind === "Paging" ||
    view.kind === "BTree" ||
    view.kind === "Transactions";

  const svg = (
    <svg
      width={fluid ? "100%" : width}
      height={fluid ? undefined : height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      style={fluid ? { maxWidth: width, height: "auto" } : undefined}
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
        data-recipe={recipe?.kind}
        data-recipe-duration={recipe?.durationMs}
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
        {fluid ? null : (
          <Label
            id={`lane-title:${lane}`}
            x={10}
            y={16}
            text={laneTitle}
            anchor="start"
            mono
          />
        )}
        {renderScene(view, layout, reducedMotion, {
          x: width / 2,
          y: height / 2,
        })}
      </g>
    </svg>
  );

  if (!fluid) {
    return svg;
  }
  return (
    <div className="lane-frame" data-lane={lane}>
      <div className="lane-frame-head">{laneTitle}</div>
      {svg}
    </div>
  );
}
