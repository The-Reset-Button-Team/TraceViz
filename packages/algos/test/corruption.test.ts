import { describe, expect, it } from "vitest";
import {
  CORRUPTION_KINDS,
  corruptTrace,
  validateTrace,
} from "@traceviz/core";
import { ALGORITHM_IDS, ALGORITHM_REGISTRY } from "../src/index";
import { representativeTrace } from "./helpers";

const SEEDS = 1_000;

describe("seeded corruption rejection", () => {
  for (const id of ALGORITHM_IDS) {
    describe(id, () => {
      const module = ALGORITHM_REGISTRY[id];
      const trace = representativeTrace(id);

      for (const kind of CORRUPTION_KINDS) {
        it(`${kind}: ${String(SEEDS)} seeds are rejected`, () => {
          const escaped: number[] = [];
          for (let seed = 0; seed < SEEDS; seed += 1) {
            const corrupted = corruptTrace(trace, kind, seed);
            const result = validateTrace(
              corrupted.trace,
              module.invariants,
            );
            if (result.ok) {
              escaped.push(seed);
            }
          }
          expect(escaped).toEqual([]);
        });
      }
    });
  }
});
