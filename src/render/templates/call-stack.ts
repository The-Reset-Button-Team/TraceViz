import type { TraceEvent } from "../../vta/types";
import type { PrimitiveState } from "../primitives/types";

/** A frame reconstructed from emitted `call` / `return` events. */
export type CallRange = { readonly low: number; readonly high: number };

export type CallFrame = {
  /** Stable id, derived from the `call` event_id. */
  id: string;
  fn: string;
  depth: number;
  range?: CallRange | undefined;
  state: PrimitiveState;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readRange(value: unknown): CallRange | undefined {
  if (Array.isArray(value) && value.length >= 2) {
    const low = readNumber(value[0]);
    const high = readNumber(value[1]);
    return low !== undefined && high !== undefined ? { low, high } : undefined;
  }
  if (isRecord(value)) {
    const low = readNumber(value["low"]);
    const high = readNumber(value["high"]);
    return low !== undefined && high !== undefined ? { low, high } : undefined;
  }
  return undefined;
}

/**
 * Reconstruct the active call stack up to `seq` by folding the emitted
 * `call` / `return` events. This is a view reduction over the trace; it never
 * computes algorithm state.
 */
export function callStackAt(
  events: readonly TraceEvent[],
  seq: number,
): readonly CallFrame[] {
  const stack: CallFrame[] = [];
  for (const event of events) {
    if (event.seq > seq) {
      break;
    }
    if (event.type === "call") {
      const fn =
        typeof event.payload["fn"] === "string" ? event.payload["fn"] : "call";
      const depth = readNumber(event.payload["depth"]) ?? stack.length;
      const frame: CallFrame = {
        id: event.event_id,
        fn,
        depth,
        state: "active",
      };
      const range = readRange(event.payload["range"]);
      if (range !== undefined) {
        frame.range = range;
      }
      stack.push(frame);
    } else if (event.type === "return") {
      stack.pop();
    }
  }
  return stack.map((frame, index) => ({
    ...frame,
    state: index === stack.length - 1 ? "active" : "idle",
  }));
}
