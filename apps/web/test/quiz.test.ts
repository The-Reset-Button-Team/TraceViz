import { describe, expect, it } from "vitest";
import { eventSignature } from "@traceviz/core";
import { bubbleSort } from "@traceviz/algos";
import { describeEvent } from "../src/lib/describe";
import { buildPredictionOptions } from "../src/lib/quiz";

describe("prediction options", () => {
  it("builds four unique options including the correct event", () => {
    const trace = bubbleSort.generate({ array: [3, 1, 2] });
    const expected = trace.events[0];
    if (expected === undefined) {
      throw new Error("bad fixture");
    }
    const options = buildPredictionOptions(expected, trace);
    expect(options).toHaveLength(4);
    const signatures = options.map(eventSignature);
    expect(new Set(signatures).size).toBe(signatures.length);
    expect(signatures).toContain(eventSignature(expected));
  });

  it("fills options when the trace has very few events", () => {
    const trace = bubbleSort.generate({ array: [2, 1] });
    const expected = trace.events[0];
    if (expected === undefined) {
      throw new Error("bad fixture");
    }
    const options = buildPredictionOptions(expected, trace);
    expect(options).toHaveLength(4);
    expect(
      options.filter(
        (option) => eventSignature(option) === eventSignature(expected),
      ),
    ).toHaveLength(1);
  });

  it("is deterministic for the same trace and event", () => {
    const trace = bubbleSort.generate({ array: [3, 1, 2] });
    const expected = trace.events[1];
    if (expected === undefined) {
      throw new Error("bad fixture");
    }
    const first = buildPredictionOptions(expected, trace).map(eventSignature);
    const second = buildPredictionOptions(expected, trace).map(eventSignature);
    expect(first).toEqual(second);
  });

  it("describes every event without algorithm logic", () => {
    const trace = bubbleSort.generate({ array: [3, 1, 2] });
    for (const event of trace.events) {
      expect(describeEvent(event).length).toBeGreaterThan(0);
    }
  });
});
