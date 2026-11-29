import { describe, expect, it } from "vitest";
import { replayStates, traceFidelity } from "@traceviz/core";
import { ALGORITHM_IDS, ALGORITHM_REGISTRY } from "../src/index";
import { representativeTrace } from "./helpers";

describe("trace fidelity", () => {
  for (const id of ALGORITHM_IDS) {
    it(`${id} renders every frame from replay`, () => {
      const trace = representativeTrace(id);
      const module = ALGORITHM_REGISTRY[id];
      const frames = replayStates(trace);
      expect(traceFidelity(trace)).toBe(100);
      expect(traceFidelity(trace, frames)).toBe(100);
      expect(frames).toHaveLength(trace.events.length + 1);
      expect(module.invariants.length).toBeGreaterThan(0);
    });
  }
});
