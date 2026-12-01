import type { TraceEvent } from "../../vta/types";
import { deepEqual } from "../stable";

/**
 * First seq where two ordered traces differ in event type or payload
 * (docs/vta-spec.md section 6). Returns `null` when the traces are identical.
 * If one trace is a strict prefix of the other, the first missing seq splits.
 */
export function firstDivergence(
  a: readonly TraceEvent[],
  b: readonly TraceEvent[],
): number | null {
  const shared = Math.min(a.length, b.length);
  for (let index = 0; index < shared; index += 1) {
    const left = a[index];
    const right = b[index];
    if (left === undefined || right === undefined) {
      break;
    }
    if (left.type !== right.type || !deepEqual(left.payload, right.payload)) {
      return Math.min(left.seq, right.seq);
    }
  }
  if (a.length !== b.length) {
    return shared;
  }
  return null;
}
