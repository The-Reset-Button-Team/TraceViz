/**
 * Limit contract (agent item 6). docs/vta-spec.md section 4:
 * steps 200 000, events 5 000, call depth 64, array <= 32.
 * Exceeding a limit ends the run with status `limit`, never a hang.
 */
import { describe, expect, it } from "vitest";
import { runProgram } from "../support/lang";

const BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

const STEP_LIMIT = 200_000;
const EVENT_LIMIT = 5_000;
const ARRAY_LIMIT = 32;

describe("limits: termination", () => {
  it("an infinite loop stops with status limit inside the step budget", () => {
    const run = runProgram("while true do\nend", { arr: [1], n: 1 });
    expect(run.status).toBe("limit");
    expect(run.summary.steps).toBeLessThanOrEqual(STEP_LIMIT + 1);
    expect(run.events.length).toBeLessThanOrEqual(EVENT_LIMIT);
  }, 30_000);

  it("a program that emits more than the event budget stops with status limit", () => {
    const source = [
      "for k from 0 to 5999 do",
      "  swap(0, 1)",
      "end",
    ].join("\n");
    const run = runProgram(source, { arr: [2, 1], n: 2 });
    expect(run.status).toBe("limit");
    expect(run.events.length).toBeLessThanOrEqual(EVENT_LIMIT);
    expect(run.summary.steps).toBeLessThanOrEqual(STEP_LIMIT + 1);
  }, 30_000);

  it("a depth bomb stops with status limit at call depth 64", () => {
    const source = [
      "def f(x)",
      "  if x > 0 then",
      "    f(x - 1)",
      "  end",
      "end",
      "f(1000)",
    ].join("\n");
    const run = runProgram(source, { arr: [1], n: 1 });
    expect(run.status).toBe("limit");
    expect(run.events.length).toBeLessThanOrEqual(EVENT_LIMIT);
  }, 30_000);
});

describe("limits: input sizes", () => {
  it(`accepts exactly ${String(ARRAY_LIMIT)} elements`, () => {
    const arr = Array.from({ length: ARRAY_LIMIT }, (_, index) =>
      ARRAY_LIMIT - index,
    );
    const run = runProgram(BUBBLE_SOURCE, { arr, n: arr.length });
    expect(run.status).toBe("completed");
    expect(run.events.length).toBeLessThanOrEqual(EVENT_LIMIT);
  });

  it("rejects an oversized array (33 elements)", () => {
    const arr = Array.from({ length: ARRAY_LIMIT + 1 }, (_, index) =>
      ARRAY_LIMIT + 1 - index,
    );
    const run = runProgram(BUBBLE_SOURCE, { arr, n: arr.length });
    expect(["error", "limit"]).toContain(run.status);
  });

  it("rejects an oversized n even when the array is short", () => {
    const run = runProgram(BUBBLE_SOURCE, { arr: [1, 2], n: ARRAY_LIMIT + 1 });
    expect(["error", "limit"]).toContain(run.status);
  });
});

describe("interpreter state contract", () => {
  it("run state is JSON-serializable (explicit stack, no host objects)", () => {
    const run = runProgram(BUBBLE_SOURCE, { arr: [3, 1, 2], n: 3 });
    expect(run.status).toBe("completed");
    const serialized = JSON.stringify(run);
    expect(serialized.length).toBeGreaterThan(0);
    const roundTripped = JSON.parse(serialized) as Record<string, unknown>;
    expect(roundTripped["initial_state"]).toEqual(run.initial_state);
    expect(roundTripped["final_state"]).toEqual(run.final_state);
  });
});
