import type { Trace } from "../src/schema";

export function sampleTrace(): Trace {
  return {
    schemaVersion: "1.0",
    algorithm: "bubble_sort",
    algorithmVersion: "1.0.0",
    input: { array: [3, 1, 2] },
    initialState: { array: [3, 1, 2] },
    events: [
      {
        seq: 0,
        type: "compare",
        line: 1,
        payload: { i: 0, j: 1, left: 3, right: 1 },
      },
      {
        seq: 1,
        type: "swap",
        line: 2,
        payload: { i: 0, j: 1, before: [3, 1], after: [1, 3] },
      },
      {
        seq: 2,
        type: "compare",
        line: 1,
        payload: { i: 1, j: 2, left: 3, right: 2 },
      },
      {
        seq: 3,
        type: "swap",
        line: 2,
        payload: { i: 1, j: 2, before: [3, 2], after: [2, 3] },
      },
    ],
    finalState: { array: [1, 2, 3] },
    summary: { eventCount: 4, status: "completed" },
  };
}
