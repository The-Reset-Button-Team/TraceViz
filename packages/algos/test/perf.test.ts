import { describe, expect, it } from "vitest";
import { validateTrace } from "@traceviz/core";
import { bubbleSort } from "../src/index";

describe("validator performance", () => {
  it("validates a trace with at least 500 events in under 50ms", () => {
    const array = Array.from({ length: 32 }, (_, index) => 32 - index);
    const trace = bubbleSort.generate({ array });
    expect(trace.events.length).toBeGreaterThanOrEqual(500);

    const started = Date.now();
    const result = validateTrace(trace, bubbleSort.invariants);
    const elapsed = Date.now() - started;

    expect(result.ok).toBe(true);
    expect(elapsed).toBeLessThan(50);
  });
});
