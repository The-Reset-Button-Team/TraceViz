import * as React from "react";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import { makeEntityId } from "../primitives/geometry";
import type { Point } from "../primitives/types";
import type { CallFrame } from "./call-stack";

export type CallStackStripProps = {
  frames: readonly CallFrame[];
  origin?: Point | undefined;
  reducedMotion?: boolean | undefined;
};

const FRAME_WIDTH = 96;
const FRAME_HEIGHT = 28;
const FRAME_PITCH = 108;
/** Range labels sit above each frame; the heading sits above that row. */
const RANGE_OFFSET = FRAME_HEIGHT / 2 + 10;
const HEADING_OFFSET = RANGE_OFFSET + 16;
const ORIGIN: Point = { x: 0, y: 0 };

/**
 * The recursion call stack, left (outermost) to right (innermost). Frames come
 * from `callStackAt`, which folds emitted `call`/`return` events only.
 */
function CallStackStripImpl(props: CallStackStripProps): React.ReactElement {
  const { frames, origin = ORIGIN, reducedMotion } = props;

  return (
    <g data-template="CallStackStrip">
      <Label
        id="callstack:label"
        x={origin.x}
        y={origin.y - HEADING_OFFSET}
        text="call stack"
        anchor="start"
      />
      {frames.length === 0 ? (
        <Label
          id="callstack:empty"
          x={origin.x}
          y={origin.y + FRAME_HEIGHT / 2}
          text="empty"
          anchor="start"
        />
      ) : (
        frames.map((frame, index) => {
          const x = origin.x + FRAME_WIDTH / 2 + index * FRAME_PITCH;
          const y = origin.y + FRAME_HEIGHT / 2;
          return (
            <g key={makeEntityId("frame", frame.id)}>
              <Node
                id={makeEntityId("frame", frame.id)}
                x={x}
                y={y}
                value={frame.fn}
                shape="box"
                width={FRAME_WIDTH}
                height={FRAME_HEIGHT}
                state={frame.state}
                reducedMotion={reducedMotion}
              />
              <Label
                id={makeEntityId("frame-depth", frame.id)}
                x={x}
                y={y + FRAME_HEIGHT / 2 + 10}
                text={`depth ${frame.depth}`}
                mono
                fontSize={10}
              />
              {frame.range === undefined ? null : (
                <Label
                  id={makeEntityId("frame-range", frame.id)}
                  x={x}
                  y={y - RANGE_OFFSET}
                  text={`${frame.range.low}..${frame.range.high}`}
                  mono
                  fontSize={10}
                />
              )}
            </g>
          );
        })
      )}
    </g>
  );
}

export const CallStackStrip = React.memo(CallStackStripImpl);
