import { describe, expect, it } from "vitest";
import {
  buildHintLadder,
  hintForAttempt,
  renderPredicate,
  renderWhyNot,
} from "../src/hints";
import { sampleTrace } from "./fixtures";

function traceWithCompareOnly() {
  return {
    schemaVersion: "1.0" as const,
    algorithm: "bubble_sort",
    algorithmVersion: "1.0.0",
    input: { array: [1, 2] },
    initialState: { array: [1, 2] },
    events: [
      {
        seq: 0,
        type: "compare" as const,
        line: 1,
        payload: { i: 0, j: 1, left: 1, right: 2 },
      },
    ],
    finalState: { array: [1, 2] },
    summary: { eventCount: 1, status: "completed" as const },
  };
}

describe("hints", () => {
  it("renders the exact predicate for each event", () => {
    const trace = sampleTrace();
    const compare = trace.events[0];
    const swap = trace.events[1];
    if (compare === undefined || swap === undefined) {
      throw new Error("bad fixture");
    }
    expect(renderPredicate(trace, compare)).toContain("array[0] (3)");
    expect(renderPredicate(trace, compare)).toContain("array[1] (1)");
    expect(renderPredicate(trace, swap)).toContain(
      "swapped from [3, 1] to [1, 3]",
    );
  });

  it("renders a trace-grounded why-not answer", () => {
    const trace = sampleTrace();
    const compare = trace.events[0];
    const swap = trace.events[1];
    if (compare === undefined || swap === undefined) {
      throw new Error("bad fixture");
    }
    expect(renderWhyNot(trace, compare)).toContain(
      "swap immediately after",
    );
    expect(renderWhyNot(trace, swap)).toContain(
      "no other array slot changed",
    );

    const quiet = traceWithCompareOnly();
    const first = quiet.events[0];
    if (first === undefined) {
      throw new Error("bad fixture");
    }
    expect(renderWhyNot(quiet, first)).toContain(
      "records no swap immediately after",
    );
    expect(renderWhyNot(quiet, first)).toContain("end of the trace");
  });

  it("releases the answer only after the threshold", () => {
    const trace = sampleTrace();
    const swap = trace.events[1];
    if (swap === undefined) {
      throw new Error("bad fixture");
    }
    const ladder = buildHintLadder(trace, swap);
    expect(hintForAttempt(ladder, 0).level).toBe("question");
    expect(hintForAttempt(ladder, 1).level).toBe("pointer");
    expect(hintForAttempt(ladder, 2).level).toBe("pointer");
    expect(hintForAttempt(ladder, 3).level).toBe("answer");
    expect(hintForAttempt(ladder, 10).level).toBe("answer");
    expect(hintForAttempt(ladder, 3).text).toBe(ladder.answer);
  });
});
