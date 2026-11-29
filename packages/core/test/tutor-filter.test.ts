import { describe, expect, it } from "vitest";
import { filterTutorReply } from "../src/tutor-filter";
import type { Trace, TraceEvent } from "../src/schema";
import { sampleTrace } from "./fixtures";

function traceWithVisit(): { trace: Trace; event: TraceEvent } {
  const event: TraceEvent = {
    seq: 0,
    type: "visit_node",
    line: 1,
    payload: { nodeId: "A" },
  };
  return {
    event,
    trace: {
      schemaVersion: "1.0",
      algorithm: "bfs",
      algorithmVersion: "1.0.0",
      input: { nodes: ["A", "B"] },
      initialState: { nodes: ["A", "B"], visited: [] },
      events: [event],
      finalState: { nodes: ["A", "B"], visited: ["A"] },
      summary: { eventCount: 1, status: "completed" },
    },
  };
}

function traceWithSetVar(): { trace: Trace; event: TraceEvent } {
  const event: TraceEvent = {
    seq: 0,
    type: "set_var",
    line: 1,
    payload: { name: "found", before: null, after: 2 },
  };
  return {
    event,
    trace: {
      schemaVersion: "1.0",
      algorithm: "binary_search",
      algorithmVersion: "1.0.0",
      input: { array: [1, 2, 3], target: 2 },
      initialState: { vars: { found: null } },
      events: [event],
      finalState: { vars: { found: 2 } },
      summary: { eventCount: 1, status: "completed" },
    },
  };
}

describe("tutor output filter", () => {
  it("accepts a faithful paraphrase when the answer is allowed", () => {
    const trace = sampleTrace();
    const swap = trace.events[1];
    if (swap === undefined) {
      throw new Error("bad fixture");
    }
    const result = filterTutorReply(
      "Positions 0 and 1 change places.",
      trace,
      swap,
      { answerAllowed: true, fallback: "template" },
    );
    expect(result.ok).toBe(true);
  });

  it("blocks a trace contradiction", () => {
    const trace = sampleTrace();
    const swap = trace.events[1];
    if (swap === undefined) {
      throw new Error("bad fixture");
    }
    const result = filterTutorReply(
      "They swapped indices 0 and 5.",
      trace,
      swap,
      { answerAllowed: true, fallback: "template" },
    );
    expect(result).toEqual({
      ok: false,
      reason: "contradiction",
      fallback: "template",
    });
  });

  it("blocks an answer leak before the threshold", () => {
    const trace = sampleTrace();
    const swap = trace.events[1];
    if (swap === undefined) {
      throw new Error("bad fixture");
    }
    const result = filterTutorReply(
      "The answer is: swap 0 and 1.",
      trace,
      swap,
      { answerAllowed: false, fallback: "question" },
    );
    expect(result).toEqual({
      ok: false,
      reason: "leak",
      fallback: "question",
    });
  });

  it("blocks a contradicting visited node", () => {
    const { trace, event } = traceWithVisit();
    const result = filterTutorReply(
      "Node B was visited.",
      trace,
      event,
      { answerAllowed: true, fallback: "template" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("contradiction");
    }
  });

  it("blocks a contradicting variable assignment", () => {
    const { trace, event } = traceWithSetVar();
    const result = filterTutorReply(
      "found became 3.",
      trace,
      event,
      { answerAllowed: true, fallback: "template" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("contradiction");
    }
  });

  it("rejects empty output and events not in the trace", () => {
    const trace = sampleTrace();
    const swap = trace.events[1];
    if (swap === undefined) {
      throw new Error("bad fixture");
    }
    expect(
      filterTutorReply("   ", trace, swap, {
        answerAllowed: true,
        fallback: "template",
      }),
    ).toEqual({ ok: false, reason: "empty", fallback: "template" });

    const missing: TraceEvent = { ...swap, seq: 99 };
    expect(
      filterTutorReply("Positions 0 and 1 change places.", trace, missing, {
        answerAllowed: true,
        fallback: "template",
      }),
    ).toEqual({
      ok: false,
      reason: "contradiction",
      fallback: "template",
    });
  });
});
