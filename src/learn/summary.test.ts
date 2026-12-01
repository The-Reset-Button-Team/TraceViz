import { describe, expect, it } from "vitest";
import {
  createAttemptLog,
  recordAttempt,
  type Attempt,
  type AttemptKind,
  type AttemptLog,
} from "./attempts";
import { summarize, summarizeAttempts, weakConcepts } from "./summary";

function add(
  log: AttemptLog,
  kind: AttemptKind,
  correct: boolean,
  runId = "run",
): void {
  const entry: Attempt = {
    runId,
    kind,
    predicted: null,
    actual: null,
    correct,
    ms: 1,
  };
  recordAttempt(log, entry);
}

describe("weak concept summary", () => {
  it("returns nothing for an empty log", () => {
    expect(weakConcepts(createAttemptLog())).toEqual([]);
  });

  it("returns nothing when every attempt was correct", () => {
    const log = createAttemptLog();
    add(log, "predict", true);
    add(log, "fork", true);
    add(log, "code", true);
    expect(weakConcepts(log)).toEqual([]);
  });

  it("names a wrong prediction concept with a fixed template", () => {
    const log = createAttemptLog();
    add(log, "predict", false);
    const concepts = weakConcepts(log);
    expect(concepts).toHaveLength(1);
    expect(concepts[0]).toEqual({
      kind: "predict",
      label: "Predicting the result of a change",
      detail:
        "1 of 1 predictions were off. Compare the two runs at the first step where they differ before answering.",
      attempts: 1,
      incorrect: 1,
    });
  });

  it("counts every attempt of a kind, not only the wrong ones", () => {
    const log = createAttemptLog();
    add(log, "code", false);
    add(log, "code", true);
    add(log, "code", false);
    const [concept] = weakConcepts(log);
    expect(concept?.attempts).toBe(3);
    expect(concept?.incorrect).toBe(2);
    expect(concept?.detail).toContain("2 of 3 code edits were off");
  });

  it("orders by wrong count and shows at most two concepts", () => {
    const log = createAttemptLog();
    add(log, "predict", false);
    add(log, "fork", false);
    add(log, "fork", false);
    add(log, "code", false);
    add(log, "code", false);
    add(log, "code", false);
    const concepts = weakConcepts(log);
    expect(concepts.map((concept) => concept.kind)).toEqual(["code", "fork"]);
  });

  it("uses attempt count as the tie-breaker", () => {
    const log = createAttemptLog();
    add(log, "predict", false);
    add(log, "fork", false);
    add(log, "fork", true);
    const concepts = weakConcepts(log);
    expect(concepts.map((concept) => concept.kind)).toEqual(["fork", "predict"]);
  });

  it("accepts a limit and clamps it to two", () => {
    const log = createAttemptLog();
    add(log, "predict", false);
    add(log, "fork", false);
    add(log, "code", false);
    expect(weakConcepts(log, 0)).toEqual([]);
    expect(weakConcepts(log, 1)).toHaveLength(1);
    expect(weakConcepts(log, 9)).toHaveLength(2);
  });

  it("exposes the same function under the summary aliases", () => {
    const log = createAttemptLog();
    add(log, "predict", false);
    expect(summarizeAttempts(log)).toEqual(weakConcepts(log));
    expect(summarize(log)).toEqual(weakConcepts(log));
  });
});
