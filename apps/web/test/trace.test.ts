import { describe, expect, it } from "vitest";
import {
  exampleInputText,
  initialInputText,
  parseInput,
  runFromText,
} from "../src/lib/trace";

describe("web trace loading", () => {
  it("runs and validates a known-good trace", () => {
    const result = runFromText(
      "bubble_sort",
      JSON.stringify({ array: [3, 1, 2] }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.validated.frames).toHaveLength(
        result.trace.events.length + 1,
      );
      expect(result.validated.hash).toMatch(/^fnv1a64:/);
      expect(result.validated.invariants.every((item) => item.ok)).toBe(
        true,
      );
    }
  });

  it("reports malformed JSON and invalid algorithm input", () => {
    expect(runFromText("bubble_sort", "{").ok).toBe(false);
    expect(
      runFromText("bubble_sort", JSON.stringify({ array: "nope" })).ok,
    ).toBe(false);
    expect(
      runFromText(
        "binary_search",
        JSON.stringify({ array: [3, 1, 2], target: 2 }),
      ).ok,
    ).toBe(false);
  });

  it("exposes initial and preset inputs as JSON", () => {
    const initial = initialInputText("bubble_sort");
    expect(parseInput(initial).ok).toBe(true);
    const preset = exampleInputText("bubble_sort", 2);
    expect(parseInput(preset).ok).toBe(true);
  });
});
