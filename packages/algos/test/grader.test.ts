import { describe, expect, it } from "vitest";
import {
  eventSignature,
  gradeMove,
  gradePrediction,
  replayStates,
  type TraceEvent,
} from "@traceviz/core";
import { ALGORITHM_IDS, ALGORITHM_REGISTRY } from "../src/index";
import { representativeTrace } from "./helpers";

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
        payload: {
          ...event.payload,
          value: `${String(event.payload.value)}_wrong`,
        },
      };
    case "push":
    case "pop":
      return {
        ...event,
        payload: {
          ...event.payload,
          value: `${String(event.payload.value)}_wrong`,
        },
      };
    case "set_var":
      return {
        ...event,
        payload: {
          ...event.payload,
          after: `${String(event.payload.after)}_wrong`,
        },
      };
  }
}

describe("grader exactness across all algorithms", () => {
  for (const id of ALGORITHM_IDS) {
    it(`${id} grades every event exactly`, () => {
      const trace = representativeTrace(id);
      const frames = replayStates(trace);
      for (let index = 0; index < trace.events.length; index += 1) {
        const expected = trace.events[index];
        const state = frames[index];
        const next = frames[index + 1];
        if (
          expected === undefined ||
          state === undefined ||
          next === undefined
        ) {
          throw new Error("bad trace");
        }
        expect(eventSignature(expected)).toBe(eventSignature(expected));
        expect(gradePrediction(expected, expected).correct).toBe(true);
        expect(gradePrediction(expected, tamper(expected)).correct).toBe(
          false,
        );
        const move = gradeMove(state, expected);
        expect(move.ok).toBe(true);
        if (move.ok) {
          expect(move.state).toEqual(next);
        }
      }
      expect(ALGORITHM_REGISTRY[id].invariants.length).toBeGreaterThan(0);
    });
  }
});
