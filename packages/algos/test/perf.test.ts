import { describe, expect, it } from "vitest";
import { validateTrace } from "@traceviz/core";
import { bubbleSort } from "../src/index";

describe("validator performance", () => {
  it("validates a trace with at least 500 events in under 50ms", () => {
    const array = Array.from({ length: 32 }, (_, index) => 32 - index);
    const trace = bubbleSort.generate({ array });
    expect(trace.events.length).toBeGreaterThanOrEqual(500);

    // Warm up JIT and module-level parsers before measuring steady state.
    // A cold first call includes compilation and says little about the budget.
    expect(validateTrace(trace, bubbleSort.invariants).ok).toBe(true);

    const samples: number[] = [];
    for (let run = 0; run < 5; run += 1) {
      const started = performance.now();
      const result = validateTrace(trace, bubbleSort.invariants);
      samples.push(performance.now() - started);
      expect(result.ok).toBe(true);
    }

    const best = Math.min(...samples);
    expect(best).toBeLessThan(50);
  });
});
