import { describe, expect, it } from "vitest";
import {
  eventSignature,
  replayStates,
} from "@traceviz/core";
import {
  bfs,
  binarySearch,
  bubbleSort,
  dfs,
} from "@traceviz/algos";
import {
  buildCompare,
  buildDequeue,
  buildEnqueue,
  buildPop,
  buildProbe,
  buildPush,
  buildSetVar,
  buildSwap,
  buildVisit,
  buildWrite,
  firstContainerId,
  parseContainerValue,
  parseScalar,
} from "../src/lib/simulate";

function requireEvent<T>(value: T | null): T {
  if (value === null) {
    throw new Error("builder returned null");
  }
  return value;
}

describe("be-the-computer move builders", () => {
  it("builds array moves that match the trace exactly", () => {
    const trace = bubbleSort.generate({ array: [3, 1, 2] });
    const frames = replayStates(trace);
    const state = frames[0];
    if (state === undefined) {
      throw new Error("bad fixture");
    }
    const compare = requireEvent(buildCompare(state, 0, 1));
    const swap = requireEvent(buildSwap(state, 0, 1));
    const first = trace.events[0];
    const second = trace.events[1];
    if (first === undefined || second === undefined) {
      throw new Error("bad fixture");
    }
    expect(eventSignature(compare)).toBe(eventSignature(first));
    expect(eventSignature(swap)).toBe(eventSignature(second));

    const write = requireEvent(buildWrite(state, 2, 9));
    expect(write.type).toBe("write");
    if (write.type === "write") {
      expect(write.payload.oldValue).toBe(2);
      expect(write.payload.newValue).toBe(9);
    }
  });

  it("builds binary search probe and variable moves", () => {
    const trace = binarySearch.generate({ array: [1, 3, 5, 7], target: 5 });
    const frames = replayStates(trace);
    const setVar = trace.events[0];
    const compare = trace.events[1];
    const state = frames[0];
    const midState = frames[1];
    if (
      setVar === undefined ||
      compare === undefined ||
      state === undefined ||
      midState === undefined
    ) {
      throw new Error("bad fixture");
    }
    const builtSet = buildSetVar(state, "mid", 1);
    expect(eventSignature(builtSet)).toBe(eventSignature(setVar));
    if (compare.type !== "compare") {
      throw new Error("bad fixture");
    }
    const probe = requireEvent(buildProbe(midState, compare.payload.i));
    expect(eventSignature(probe)).toBe(eventSignature(compare));
  });

  it("builds graph queue and stack moves", () => {
    const graph = {
      nodes: ["A", "B"],
      edges: [["A", "B"]],
      start: "A",
    };
    const bfsTrace = bfs.generate(graph);
    const bfsFrames = replayStates(bfsTrace);
    const initial = bfsFrames[0];
    const afterEnqueue = bfsFrames[1];
    if (initial === undefined || afterEnqueue === undefined) {
      throw new Error("bad fixture");
    }
    const enqueue = buildEnqueue("q", "A");
    const dequeue = requireEvent(buildDequeue(afterEnqueue, "q"));
    const visit = buildVisit("A");
    const first = bfsTrace.events[0];
    const second = bfsTrace.events[1];
    const third = bfsTrace.events[2];
    if (first === undefined || second === undefined || third === undefined) {
      throw new Error("bad fixture");
    }
    expect(eventSignature(enqueue)).toBe(eventSignature(first));
    expect(eventSignature(dequeue)).toBe(eventSignature(second));
    expect(eventSignature(visit)).toBe(eventSignature(third));
    expect(firstContainerId(initial.queues)).toBe("q");

    const dfsTrace = dfs.generate(graph);
    const dfsFrames = replayStates(dfsTrace);
    const dfsAfterPush = dfsFrames[1];
    if (dfsAfterPush === undefined) {
      throw new Error("bad fixture");
    }
    const push = buildPush("s", "A");
    const pop = requireEvent(buildPop(dfsAfterPush, "s"));
    expect(push.type).toBe("push");
    expect(pop.type).toBe("pop");
  });

  it("parses scalar and container values deterministically", () => {
    expect(parseScalar("42")).toBe(42);
    expect(parseScalar("true")).toBe(true);
    expect(parseScalar("null")).toBe(null);
    expect(parseScalar("found")).toBe("found");
    expect(parseContainerValue("7")).toBe(7);
    expect(parseContainerValue("A")).toBe("A");
  });
});
