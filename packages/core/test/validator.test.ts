import { describe, expect, it } from "vitest";
import {
  validateTrace,
  type InvariantCheck,
} from "../src/validator";
import { hashTrace } from "../src/hash";
import { sampleTrace } from "./fixtures";

describe("validator", () => {
  it("accepts a correct trace and returns hash, invariants, and frames", () => {
    const result = validateTrace(sampleTrace(), [
      () => ({ name: "always", ok: true }),
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.frames).toHaveLength(5);
      expect(result.invariants).toEqual([{ name: "always", ok: true }]);
      expect(result.hash).toBe(hashTrace(result.trace));
    }
  });

  it("rejects schema violations", () => {
    const unknown = sampleTrace();
    (unknown.events[0] as unknown as { type: string }).type = "teleport";
    expect(validateTrace(unknown).ok).toBe(false);

    const extra = sampleTrace() as unknown as Record<string, unknown>;
    extra.unexpected = 1;
    expect(validateTrace(extra).ok).toBe(false);
  });

  it("rejects a sequence gap, summary mismatch, and final-state mismatch", () => {
    const gap = sampleTrace();
    const second = gap.events[1];
    if (second !== undefined) {
      second.seq = 7;
    }
    expect(validateTrace(gap).ok).toBe(false);

    const summary = sampleTrace();
    summary.summary.eventCount = 99;
    expect(validateTrace(summary).ok).toBe(false);

    const final = sampleTrace();
    final.finalState = { array: [3, 2, 1] };
    expect(validateTrace(final).ok).toBe(false);
  });

  it("rejects a trace whose replay fails", () => {
    const trace = sampleTrace();
    const compare = trace.events[0];
    if (compare !== undefined && compare.type === "compare") {
      compare.payload.left = 99;
    }
    expect(validateTrace(trace).ok).toBe(false);
  });

  it("rejects a failing invariant and reports its detail", () => {
    const failing: InvariantCheck = () => ({
      name: "always fails",
      ok: false,
      detail: "expected failure",
    });
    const result = validateTrace(sampleTrace(), [failing]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "invariant",
            message: "always fails: expected failure",
          }),
        ]),
      );
    }
  });
});
