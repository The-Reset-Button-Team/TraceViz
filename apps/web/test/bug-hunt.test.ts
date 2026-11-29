import { describe, expect, it } from "vitest";
import { validateTrace } from "@traceviz/core";
import { bubbleSort } from "@traceviz/algos";
import { createBugHunt } from "../src/lib/bug-hunt";

describe("bug hunt setup", () => {
  const trace = bubbleSort.generate({ array: [5, 1, 4, 2, 8, 3] });

  it("creates an invalid trace with a known bad step", () => {
    const hunt = createBugHunt(trace, bubbleSort.invariants, 1);
    expect(hunt).not.toBeNull();
    if (hunt === null) {
      return;
    }
    expect(hunt.targetSeq).toBeGreaterThanOrEqual(0);
    expect(hunt.targetSeq).toBeLessThan(trace.events.length);
    expect(hunt.frames).toHaveLength(hunt.targetSeq + 1);
    expect(hunt.error.length).toBeGreaterThan(0);
    expect(
      validateTrace(hunt.trace, bubbleSort.invariants).ok,
    ).toBe(false);
  });

  it("returns a usable challenge across seeds", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const hunt = createBugHunt(trace, bubbleSort.invariants, seed);
      expect(hunt, `seed ${String(seed)}`).not.toBeNull();
      if (hunt !== null) {
        expect(hunt.targetSeq).toBeLessThan(trace.events.length);
        expect(hunt.frames.length).toBeGreaterThan(0);
      }
    }
  });
});
