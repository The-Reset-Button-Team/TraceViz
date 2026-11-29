import { describe, expect, it } from "vitest";
import { replayStates } from "../src/reducer";
import {
  eventSignature,
  gradeBugStep,
  gradeMove,
  gradePrediction,
} from "../src/grader";
import type { TraceEvent } from "../src/schema";
import { sampleTrace } from "./fixtures";

function tamper(event: TraceEvent): TraceEvent {
  switch (event.type) {
    case "compare":
      return {
        ...event,
        payload: { ...event.payload, left: event.payload.left + 1 },
      };
    case "swap":
      return {
        ...event,
        payload: {
          ...event.payload,
          before: [event.payload.before[0] + 1, event.payload.before[1]],
        },
      };
    case "write":
      return {
        ...event,
        payload: { ...event.payload, oldValue: event.payload.oldValue + 1 },
      };
    case "visit_node":
      return {
        ...event,
        payload: { nodeId: `${event.payload.nodeId}_wrong` },
      };
    case "enqueue":
    case "dequeue":
      return {
        ...event,
        payload: { ...event.payload, value: `${String(event.payload.value)}_wrong` },
      };
    case "push":
    case "pop":
      return {
        ...event,
        payload: { ...event.payload, value: `${String(event.payload.value)}_wrong` },
      };
    case "set_var":
      return {
        ...event,
        payload: { ...event.payload, after: `${String(event.payload.after)}_wrong` },
      };
  }
}

describe("grader", () => {
  it("is exact on every prediction", () => {
    const trace = sampleTrace();
    for (const expected of trace.events) {
      expect(gradePrediction(expected, expected).correct).toBe(true);
      expect(eventSignature(expected)).toBe(eventSignature(expected));
      expect(gradePrediction(expected, tamper(expected)).correct).toBe(
        false,
      );
    }
  });

  it("grades bug-hunt steps exactly", () => {
    expect(gradeBugStep(2, 2)).toEqual({
      correct: true,
      detail: "step 2 is the corrupted step",
    });
    expect(gradeBugStep(2, 3).correct).toBe(false);
  });

  it("replays learner moves and grades them with the reducer", () => {
    const trace = sampleTrace();
    const frames = replayStates(trace);
    for (let index = 0; index < trace.events.length; index += 1) {
      const move = trace.events[index];
      const state = frames[index];
      const next = frames[index + 1];
      if (move === undefined || state === undefined || next === undefined) {
        throw new Error("bad fixture");
      }
      const result = gradeMove(state, move);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.state).toEqual(next);
      }
    }

    const invalid: TraceEvent = {
      seq: 0,
      type: "compare",
      line: 1,
      payload: { i: 99, left: 1, right: 2 },
    };
    const firstState = frames[0];
    if (firstState === undefined) {
      throw new Error("bad fixture");
    }
    expect(gradeMove(firstState, invalid).ok).toBe(false);
  });
});
