import { describe, expect, it } from "vitest";
import {
  ReplayError,
  applyEvent,
  replayStates,
  replayTrace,
} from "../src/reducer";
import { stableStringify } from "../src/hash";
import type { TraceEvent, TraceState } from "../src/schema";
import { sampleTrace } from "./fixtures";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

function event(partial: DistributiveOmit<TraceEvent, "seq">): TraceEvent {
  return { ...partial, seq: 0 } as TraceEvent;
}

describe("reducer", () => {
  it("replays a trace and never mutates its inputs", () => {
    const trace = sampleTrace();
    const before = stableStringify(trace);
    const frames = replayStates(trace);
    expect(frames).toHaveLength(trace.events.length + 1);
    expect(frames[frames.length - 1]).toEqual({ array: [1, 2, 3] });
    expect(replayTrace(trace)).toEqual({ array: [1, 2, 3] });
    expect(stableStringify(trace)).toBe(before);
  });

  it("applies compare, swap, and write exactly", () => {
    let state: TraceState = { array: [3, 1, 2] };
    state = applyEvent(
      state,
      event({
        type: "compare",
        line: 1,
        payload: { i: 0, j: 1, left: 3, right: 1 },
      }),
    );
    state = applyEvent(
      state,
      event({
        type: "swap",
        line: 2,
        payload: { i: 0, j: 1, before: [3, 1], after: [1, 3] },
      }),
    );
    state = applyEvent(
      state,
      event({
        type: "write",
        line: 3,
        payload: { index: 2, oldValue: 2, newValue: 9 },
      }),
    );
    expect(state).toEqual({ array: [1, 3, 9] });
  });

  it("supports target comparisons for binary search", () => {
    const state = applyEvent(
      { array: [1, 3, 5], target: 3 },
      event({
        type: "compare",
        line: 1,
        payload: { i: 1, left: 3, right: 3 },
      }),
    );
    expect(state).toEqual({ array: [1, 3, 5], target: 3 });
  });

  it("supports graph, queue, stack, and variable events", () => {
    let state: TraceState = {};
    state = applyEvent(
      state,
      event({ type: "visit_node", line: 1, payload: { nodeId: "A" } }),
    );
    state = applyEvent(
      state,
      event({
        type: "enqueue",
        line: 2,
        payload: { queueId: "q", value: "A" },
      }),
    );
    state = applyEvent(
      state,
      event({
        type: "dequeue",
        line: 3,
        payload: { queueId: "q", value: "A" },
      }),
    );
    state = applyEvent(
      state,
      event({
        type: "push",
        line: 4,
        payload: { stackId: "s", value: 7 },
      }),
    );
    state = applyEvent(
      state,
      event({
        type: "pop",
        line: 5,
        payload: { stackId: "s", value: 7 },
      }),
    );
    state = applyEvent(
      state,
      event({
        type: "set_var",
        line: 6,
        payload: { name: "found", before: null, after: 2 },
      }),
    );
    expect(state).toEqual({
      visited: ["A"],
      queues: { q: [] },
      stacks: { s: [] },
      vars: { found: 2 },
    });
  });

  it("rejects pre-state mismatches", () => {
    expect(() =>
      applyEvent(
        { array: [3, 1] },
        event({
          type: "compare",
          line: 1,
          payload: { i: 0, j: 1, left: 4, right: 1 },
        }),
      ),
    ).toThrow(ReplayError);
    expect(() =>
      applyEvent(
        { array: [3, 1] },
        event({
          type: "swap",
          line: 1,
          payload: { i: 0, j: 1, before: [1, 3], after: [3, 1] },
        }),
      ),
    ).toThrow(ReplayError);
    expect(() =>
      applyEvent(
        { array: [3, 1] },
        event({
          type: "write",
          line: 1,
          payload: { index: 0, oldValue: 4, newValue: 1 },
        }),
      ),
    ).toThrow(ReplayError);
  });

  it("rejects out-of-bounds and empty-container operations", () => {
    expect(() =>
      applyEvent(
        { array: [1] },
        event({
          type: "compare",
          line: 1,
          payload: { i: 0, j: 1, left: 1, right: 1 },
        }),
      ),
    ).toThrow(ReplayError);
    expect(() =>
      applyEvent(
        { queues: { q: [] } },
        event({
          type: "dequeue",
          line: 1,
          payload: { queueId: "q", value: "A" },
        }),
      ),
    ).toThrow(ReplayError);
    expect(() =>
      applyEvent(
        { stacks: { s: [] } },
        event({
          type: "pop",
          line: 1,
          payload: { stackId: "s", value: "A" },
        }),
      ),
    ).toThrow(ReplayError);
    expect(() =>
      applyEvent(
        {},
        event({
          type: "set_var",
          line: 1,
          payload: { name: "x", before: 1, after: 2 },
        }),
      ),
    ).toThrow(ReplayError);
  });

  it("rejects non-contiguous sequences", () => {
    const trace = sampleTrace();
    const eventWithGap = trace.events[1];
    if (eventWithGap !== undefined) {
      eventWithGap.seq = 9;
    }
    expect(() => replayStates(trace)).toThrow(ReplayError);
  });
});
