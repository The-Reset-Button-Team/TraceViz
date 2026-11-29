import { describe, expect, it } from "vitest";
import { replayStates } from "../src/reducer";
import {
  corruptionRejectionRate,
  predictionAccuracy,
  traceFidelity,
} from "../src/metrics";
import { sampleTrace } from "./fixtures";

describe("metrics", () => {
  it("reports trace fidelity from replay frames", () => {
    const trace = sampleTrace();
    const frames = replayStates(trace);
    expect(traceFidelity(trace)).toBe(100);
    expect(traceFidelity(trace, frames)).toBe(100);
    const tampered = frames.map((frame) => ({ ...frame }));
    const first = tampered[0];
    if (first !== undefined) {
      first.array = [9, 9, 9];
    }
    expect(traceFidelity(trace, tampered)).toBeLessThan(100);
    expect(traceFidelity(trace, frames.slice(0, 2))).toBe(0);
  });

  it("computes accuracy and rejection percentages", () => {
    expect(
      predictionAccuracy([{ correct: true }, { correct: false }]),
    ).toBe(50);
    expect(predictionAccuracy([])).toBe(0);
    expect(
      corruptionRejectionRate([{ rejected: true }, { rejected: true }]),
    ).toBe(100);
    expect(
      corruptionRejectionRate([{ rejected: true }, { rejected: false }]),
    ).toBe(50);
  });
});
