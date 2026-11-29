import { describe, expect, it } from "vitest";
import { fnv1a64, hashTrace, stableStringify } from "../src/hash";
import { sampleTrace } from "./fixtures";

describe("hashing", () => {
  it("stableStringify sorts object keys and is value-stable", () => {
    expect(stableStringify({ b: 2, a: 1 })).toBe(
      stableStringify({ a: 1, b: 2 }),
    );
    expect(stableStringify([1, "x", true, null])).toBe('[1,"x",true,null]');
  });

  it("fnv1a64 is deterministic and content-sensitive", () => {
    expect(fnv1a64("trace")).toBe(fnv1a64("trace"));
    expect(fnv1a64("trace")).not.toBe(fnv1a64("trace2"));
    expect(fnv1a64("trace")).toMatch(/^[0-9a-f]{16}$/);
  });

  it("hashTrace changes when the trace changes", () => {
    const first = sampleTrace();
    const second = sampleTrace();
    second.finalState = { array: [3, 2, 1] };
    expect(hashTrace(first)).toBe(hashTrace(sampleTrace()));
    expect(hashTrace(first)).not.toBe(hashTrace(second));
  });
});
