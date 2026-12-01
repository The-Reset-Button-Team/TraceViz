import type { ReactElement } from "react";
import type { Run } from "../vta/types";
import { stateAt } from "../vta";
import {
  ArrayRow,
  BufferRow,
  CallStackStrip,
  RangeBracket,
  callStackAt,
  layoutFor,
  sceneFromState,
} from "../render";
import type { ArrayScene, CallFrame } from "../render";
import type { TraceEvent } from "../vta/types";

export type RecursionStripProps = {
  readonly run: Run;
  /** State index: 0 before the first event. */
  readonly cursor: number;
  readonly reducedMotion: boolean;
};

function arrayOfState(state: Record<string, unknown>): unknown[] {
  const array = state["array"];
  if (Array.isArray(array)) {
    return array;
  }
  const alias = state["arr"];
  return Array.isArray(alias) ? alias : [];
}

function numeric(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** `call.range` is emitted as `{lo, hi}`; older notes use `{low, high}`. */
function readEventRange(
  value: unknown,
): { readonly low: number; readonly high: number } | undefined {
  if (Array.isArray(value) && value.length >= 2) {
    const low = numeric(value[0]);
    const high = numeric(value[1]);
    return low === undefined || high === undefined ? undefined : { low, high };
  }
  if (isRecord(value)) {
    const low = numeric(value["low"] ?? value["lo"]);
    const high = numeric(value["high"] ?? value["hi"]);
    return low === undefined || high === undefined ? undefined : { low, high };
  }
  return undefined;
}

/** Ranges of the active call frames, parallel to `callStackAt`'s result. */
function activeRanges(
  events: readonly TraceEvent[],
  cursor: number,
): Array<{ readonly low: number; readonly high: number } | undefined> {
  const ranges: Array<{ readonly low: number; readonly high: number } | undefined> =
    [];
  for (const event of events) {
    if (event.seq > cursor) {
      break;
    }
    if (event.type === "call") {
      ranges.push(readEventRange(event.payload["range"]));
    } else if (event.type === "return") {
      ranges.pop();
    }
  }
  return ranges;
}

/**
 * Compact recursion view: call stack, the active range bracket and the values
 * in that range. Frames come from emitted call/return events only; the range
 * comes from the call payload or set_range state. Nothing is simulated here.
 */
export function RecursionStrip(props: RecursionStripProps): ReactElement | null {
  const { run, cursor, reducedMotion } = props;
  const state = stateAt(run, cursor);
  const frames = callStackAt(run.events, cursor - 1);
  const ranges = activeRanges(run.events, cursor - 1);
  const framesWithRanges: CallFrame[] = frames.map((frame, index) => {
    const range = ranges[index];
    return range === undefined ? frame : { ...frame, range };
  });
  const array = arrayOfState(state);
  if (array.length === 0) {
    return null;
  }

  const scene = sceneFromState("ArrayRow", state);
  if (scene.kind !== "ArrayRow") {
    return null;
  }
  const arrayScene: ArrayScene = scene;
  // Reserve a top row for the range bracket label; the compact array omits its
  // own index labels, which otherwise collide with that label.
  const origin = { x: 8, y: 32 };
  const arrayLayout = layoutFor("ArrayRow", array.length, {
    origin,
    cellSize: 24,
    gap: 4,
  });

  const topFrame = framesWithRanges[framesWithRanges.length - 1];
  const frameRange = topFrame?.range;
  const rawLow = frameRange?.low ?? numeric(state["low"]);
  const rawHigh = frameRange?.high ?? numeric(state["high"]);
  const low =
    rawLow === undefined ? null : Math.max(0, Math.min(array.length - 1, rawLow));
  const high =
    rawHigh === undefined
      ? null
      : Math.max(0, Math.min(array.length - 1, rawHigh));
  const hasRange = low !== null && high !== null && high >= low;
  const rangeValues =
    hasRange && low !== null && high !== null
      ? array.slice(low, high + 1)
      : [];

  const bufferOrigin = { x: 8, y: 104 };
  // Leave room above the frames for the range row and the call-stack heading.
  const callOrigin = { x: 8, y: hasRange ? 196 : 116 };
  const frameWidth = framesWithRanges.length * 108 + 8;
  const rangeWidth =
    hasRange && low !== null && high !== null ? (high - low + 1) * 40 + 16 : 0;
  const width = Math.max(
    arrayLayout.width + 16,
    frameWidth,
    rangeWidth,
    240,
  );
  const height =
    framesWithRanges.length > 0 ? (hasRange ? 240 : 152) : hasRange ? 152 : 72;

  return (
    <section className="recursion-panel" aria-label="Call stack and active range">
      <div className="recursion-head">
        <span>Call stack and range</span>
        <span className="mono">
          {framesWithRanges.length === 0
            ? "no active calls"
            : `${String(framesWithRanges.length)} frame${
                framesWithRanges.length === 1 ? "" : "s"
              }`}
        </span>
      </div>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={
          hasRange && low !== null && high !== null
            ? `Active range ${String(low)} through ${String(high)}`
            : "Array with no active call range"
        }
      >
        <ArrayRow
          scene={arrayScene}
          layout={arrayLayout}
          reducedMotion={reducedMotion}
          showIndices={false}
        />
        {hasRange && low !== null && high !== null ? (
          <RangeBracket
            id="active-range"
            low={low}
            high={high}
            layout={arrayLayout}
            label={`window ${String(low)}..${String(high)}`}
            reducedMotion={reducedMotion}
          />
        ) : null}
        {hasRange && rangeValues.length > 0 ? (
          <BufferRow
            values={rangeValues.map((value) =>
              typeof value === "number" || typeof value === "string"
                ? value
                : value === null
                  ? null
                  : String(value),
            )}
            capacity={rangeValues.length}
            origin={bufferOrigin}
            label="values in the active range"
            reducedMotion={reducedMotion}
          />
        ) : null}
        {framesWithRanges.length > 0 ? (
          <CallStackStrip
            frames={framesWithRanges}
            origin={callOrigin}
            reducedMotion={reducedMotion}
          />
        ) : null}
      </svg>
    </section>
  );
}
