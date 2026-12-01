import { describe, expect, it } from "vitest";
import {
  attemptsForRun,
  clearAttempts,
  createAttemptLog,
  defaultAttemptLog,
  getAttempts,
  recordAttempt,
  snapshotAttempts,
  type Attempt,
} from "./attempts";

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    runId: "run_a",
    kind: "predict",
    predicted: true,
    actual: true,
    correct: true,
    ms: 12,
    ...overrides,
  };
}

describe("attempt log", () => {
  it("starts empty", () => {
    const log = createAttemptLog();
    expect(log.entries).toEqual([]);
  });

  it("records the contract fields", () => {
    const log = createAttemptLog();
    const entry = recordAttempt(log, attempt());
    expect(entry).toEqual({
      runId: "run_a",
      kind: "predict",
      predicted: true,
      actual: true,
      correct: true,
      ms: 12,
    });
    expect(log.entries).toHaveLength(1);
  });

  it("stores wrong attempts with their predicted and actual values", () => {
    const log = createAttemptLog();
    recordAttempt(
      log,
      attempt({ predicted: 1, actual: 3, correct: false, ms: 40 }),
    );
    const [entry] = log.entries;
    expect(entry?.predicted).toBe(1);
    expect(entry?.actual).toBe(3);
    expect(entry?.correct).toBe(false);
    expect(entry?.ms).toBe(40);
  });

  it("keeps entries in recording order", () => {
    const log = createAttemptLog();
    recordAttempt(log, attempt({ runId: "first" }));
    recordAttempt(log, attempt({ runId: "second" }));
    expect(log.entries.map((entry) => entry.runId)).toEqual([
      "first",
      "second",
    ]);
  });

  it("filters by run id", () => {
    const log = createAttemptLog();
    recordAttempt(log, attempt({ runId: "run_a" }));
    recordAttempt(log, attempt({ runId: "run_b" }));
    expect(attemptsForRun(log, "run_b")).toHaveLength(1);
    expect(attemptsForRun(log, "missing")).toHaveLength(0);
    expect(getAttempts(log, "run_a")).toHaveLength(1);
    expect(getAttempts(log)).toHaveLength(2);
  });

  it("returns a snapshot that does not change with later writes", () => {
    const log = createAttemptLog();
    recordAttempt(log, attempt());
    const snapshot = snapshotAttempts(log);
    recordAttempt(log, attempt({ runId: "run_b" }));
    expect(snapshot).toHaveLength(1);
    expect(log.entries).toHaveLength(2);
  });

  it("clears the log in place", () => {
    const log = createAttemptLog();
    recordAttempt(log, attempt());
    clearAttempts(log);
    expect(log.entries).toEqual([]);
  });

  it("provides an independent default log", () => {
    clearAttempts(defaultAttemptLog);
    recordAttempt(defaultAttemptLog, attempt());
    expect(defaultAttemptLog.entries).toHaveLength(1);
    expect(createAttemptLog().entries).toHaveLength(0);
    clearAttempts(defaultAttemptLog);
  });
});
