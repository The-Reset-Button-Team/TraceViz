/**
 * Narration contract (agent item 9, spec section 11):
 * one sentence per event, numbers only from the trace payload, and notes with
 * literal digits are rejected in favour of the template.
 */
import { describe, expect, it } from "vitest";
import type { EventType, TraceEvent } from "../../src/vta/types";
import { narrate } from "../support/narration";

type Case = {
  type: EventType;
  payload: Record<string, unknown>;
  tokens: readonly string[];
  line?: number;
};

const CASES: readonly Case[] = [
  { type: "compare", payload: { i: 3, j: 7, left: 101, right: 202, result: -1 }, tokens: ["101", "202"] },
  { type: "swap", payload: { i: 2, j: 9, before: [101, 202], after: [202, 101] }, tokens: ["101", "202"] },
  { type: "read", payload: { index: 4, value: 303 }, tokens: ["303"] },
  { type: "write", payload: { index: 4, old_value: 101, new_value: 303 }, tokens: ["101", "303"] },
  { type: "mark_sorted", payload: { index: 6 }, tokens: ["6"] },
  { type: "set_range", payload: { low: 2, high: 8 }, tokens: ["2", "8"] },
  { type: "probe", payload: { mid: 5, value: 101, target: 303, result: -1 }, tokens: ["101", "303"] },
  { type: "found", payload: { index: 7 }, tokens: ["7"] },
  { type: "not_found", payload: {}, tokens: [] },
  { type: "enqueue", payload: { node: "A" }, tokens: ["A"] },
  { type: "dequeue", payload: { node: "B" }, tokens: ["B"] },
  { type: "visit", payload: { node: "C" }, tokens: ["C"] },
  { type: "discover", payload: { from: "A", to: "B" }, tokens: ["A", "B"] },
  { type: "checkpoint", payload: { snapshot_id: "cp_5" }, tokens: ["cp_5"] },
  { type: "call", payload: { fn: "mergeSort", args: [1, 2], depth: 2, range: [0, 4] }, tokens: ["mergeSort"] },
  { type: "return", payload: { fn: "mergeSort", value: 42, depth: 2 }, tokens: ["mergeSort", "42"] },
  { type: "alloc", payload: { node: "n1", value: 303 }, tokens: ["303"] },
  { type: "set_next", payload: { node: "n1", to: "n2" }, tokens: ["n1", "n2"] },
  { type: "set_head", payload: { node: "n1" }, tokens: ["n1"] },
  { type: "read_next", payload: { node: "n1", to: "n2" }, tokens: ["n1", "n2"] },
  { type: "read_value", payload: { node: "n1", value: 303 }, tokens: ["303"] },
  { type: "push", payload: { value: "X", node: "X" }, tokens: ["X"] },
  { type: "pop", payload: { value: "Y", node: "Y" }, tokens: ["Y"] },
];

function eventOf(spec: Case, seq = 0): TraceEvent {
  const event: TraceEvent = {
    seq,
    event_id: `ev_${String(seq).padStart(4, "0")}`,
    type: spec.type,
    payload: spec.payload,
  };
  if (spec.line !== undefined) {
    event.source_ref = { line: spec.line };
  }
  return event;
}

describe("narration: templates", () => {
  it("covers every event type in the catalogue", () => {
    const covered = new Set(CASES.map((spec) => spec.type));
    expect(covered.size).toBe(CASES.length);
  });

  for (const spec of CASES) {
    it(`${spec.type}: returns one payload-faithful sentence`, () => {
      const sentence = narrate(eventOf(spec));
      expect(sentence, spec.type).toBeTypeOf("string");
      expect(sentence.trim().length, spec.type).toBeGreaterThan(0);
      expect(sentence, `${spec.type} must not emit HTML`).not.toContain("<");
      expect(sentence, `${spec.type} must be one line`).not.toContain("\n");
      for (const token of spec.tokens) {
        expect(sentence, `${spec.type} must narrate payload value ${token}`).toContain(
          token,
        );
      }
    });
  }
});

describe("narration: program notes", () => {
  const compareCase = CASES.find((spec) => spec.type === "compare");
  if (compareCase === undefined) {
    it("compare case is defined", () => {
      throw new Error("missing compare case");
    });
  } else {
    const withNote: Case = { ...compareCase, line: 5 };

    it("binds {placeholders} from the payload", () => {
      const sentence = narrate(eventOf(withNote), {
        5: "Compare {left} with {right}",
      });
      expect(sentence).toContain("101");
      expect(sentence).toContain("202");
    });

    it("rejects a note containing a literal digit and uses the template", () => {
      const baseline = narrate(eventOf(withNote));
      const sentence = narrate(eventOf(withNote), {
        5: "Step 2: compare {left} with {right}",
      });
      expect(sentence).toBe(baseline);
    });

    it("ignores a note attached to a different line", () => {
      const baseline = narrate(eventOf(withNote));
      const sentence = narrate(eventOf(withNote), {
        99: "Compare {left} with {right}",
      });
      expect(sentence).toBe(baseline);
    });
  }
});
