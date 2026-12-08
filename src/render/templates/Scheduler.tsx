import * as React from "react";
import { Badge } from "../primitives/Badge";
import { Bar } from "../primitives/Bar";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import { COLORS, dataColor } from "../tokens";
import type { Tone } from "../primitives/types";
import type { Layout } from "./layout";
import type { SchedulerScene } from "./types";

export type SchedulerProps = {
  scene: SchedulerScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
};

const PHASE_TONE: Record<SchedulerScene["processes"][number]["phase"], Tone> = {
  new: "neutral",
  ready: "neutral",
  running: "accent",
  done: "success",
};

/**
 * CPU scheduling stage: one Gantt timeline, the ready queue, and a compact
 * process table. Positions are presentation geometry only; every value comes
 * from the replay state.
 */
function SchedulerImpl(props: SchedulerProps): React.ReactElement {
  const { scene, layout, reducedMotion } = props;
  const x0 = layout.origin.x + 16;
  const width = layout.width - 32;
  const makespan = Math.max(scene.makespan, 1);
  const timelineY = layout.origin.y + 34;
  const timelineH = 44;
  const scale = (width - 8) / makespan;
  const readyY = timelineY + timelineH + 44;
  const tableY = readyY + 60;

  const cards: Array<{
    process: SchedulerScene["processes"][number];
    x: number;
    y: number;
  }> = [];
  const columns = scene.processes.length > 4 ? 2 : 1;
  const cardWidth = width / columns - 8;
  scene.processes.forEach((process, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    cards.push({
      process,
      x: x0 + column * (cardWidth + 8),
      y: tableY + row * 38,
    });
  });

  return (
    <g data-template="Scheduler">
      <Label
        id="sched:timeline-title"
        x={x0}
        y={layout.origin.y + 12}
        text="CPU timeline"
        anchor="start"
        mono
      />
      <Label
        id="sched:clock"
        x={x0 + width}
        y={layout.origin.y + 12}
        text={`time ${scene.time}  ·  quantum ${scene.quantum}`}
        anchor="end"
        mono
      />
      <line
        x1={x0 + 4}
        y1={timelineY + timelineH + 8}
        x2={x0 + width - 4}
        y2={timelineY + timelineH + 8}
        stroke={COLORS.border}
        strokeWidth={1}
      />
      {scene.gantt.length === 0 ? (
        <Label
          id="sched:gantt-empty"
          x={x0 + width / 2}
          y={timelineY + timelineH / 2}
          text="waiting for the first dispatch"
          mono
        />
      ) : null}
      {scene.gantt.map((bar) => {
        const start = Math.max(0, bar.start);
        const end = Math.max(start, bar.end);
        const left = x0 + 4 + start * scale;
        const barWidth = Math.max(4, (end - start) * scale);
        return (
          <Bar
            key={bar.id}
            id={bar.id}
            x={left}
            y={timelineY}
            width={barWidth}
            height={timelineH}
            label={`P${bar.pid}`}
            state={bar.state}
            color={dataColor(bar.pid - 1)}
            reducedMotion={reducedMotion}
            ariaLabel={`Process ${bar.pid} ran from time ${start} to ${end}`}
          />
        );
      })}

      <Label
        id="sched:ready-title"
        x={x0}
        y={readyY - 16}
        text="Ready queue"
        anchor="start"
        mono
      />
      {scene.ready.length === 0 ? (
        <Label
          id="sched:ready-empty"
          x={x0 + 4}
          y={readyY + 10}
          text="empty"
          anchor="start"
          mono
        />
      ) : (
        scene.ready.map((pid, index) => (
          <Node
            key={`ready:${pid}`}
            id={`sched:ready:${pid}`}
            x={x0 + 30 + index * 46}
            y={readyY + 10}
            value={`P${pid}`}
            shape="box"
            width={38}
            height={26}
            state={scene.current === pid ? "active" : "idle"}
            reducedMotion={reducedMotion}
            ariaLabel={`Ready process ${pid}`}
          />
        ))
      )}

      <Label
        id="sched:table-title"
        x={x0}
        y={tableY - 18}
        text="Processes"
        anchor="start"
        mono
      />
      {cards.map(({ process, x, y }) => {
        const ratio =
          process.burst <= 0 ? 0 : Math.max(0, process.remaining / process.burst);
        return (
          <g key={`process:${process.id}`}>
            <Node
              id={`sched:process:${process.id}`}
              x={x + 18}
              y={y}
              value={`P${process.id}`}
              shape="box"
              width={32}
              height={22}
              state={process.state}
              color={dataColor(process.id - 1)}
              reducedMotion={reducedMotion}
              ariaLabel={`Process ${process.id}`}
            />
            <Bar
              id={`sched:remaining:${process.id}`}
              x={x + 42}
              y={y - 5}
              width={Math.max(2, (cardWidth - 110) * ratio)}
              height={10}
              state={process.state}
              reducedMotion={reducedMotion}
              ariaLabel={`Remaining burst ${process.remaining} of ${process.burst}`}
            />
            <Label
              id={`sched:remaining-label:${process.id}`}
              x={x + cardWidth - 48}
              y={y}
              text={`${process.remaining}/${process.burst}`}
              anchor="start"
              mono
              fontSize={12}
            />
            <Badge
              id={`sched:phase:${process.id}`}
              x={x + cardWidth - 12}
              y={y}
              text={process.phase}
              tone={PHASE_TONE[process.phase]}
            />
          </g>
        );
      })}
    </g>
  );
}

export const Scheduler = React.memo(SchedulerImpl);
