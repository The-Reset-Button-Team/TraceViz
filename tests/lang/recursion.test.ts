/**
 * Recursion contract (agent item 10, docs/vta-spec.md section 13):
 * merge sort matches Array.prototype.sort and emits call/return events.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import { FUZZ_RUNS, numberArrayArb } from "../support/arbitraries";
import { makeArrayInput } from "../support/input-shaping";
import { findNumberArrayField } from "../support/introspection";
import { runProgram } from "../support/lang";
import { PACKS, findProgram, getPack, programHaystack } from "../support/packs";
import { sortNumbers } from "../support/reference";
import { oracleOk } from "../support/resolve";

function arraysPack(): Pack | undefined {
  return getPack("arrays") ?? PACKS.find((pack) => pack.template === "ArrayRow");
}

const pack = arraysPack();
const mergeProgram = pack
  ? (findProgram(pack, /merge/) ??
    pack.programs.find((entry) => /merge/i.test(programHaystack(entry))))
  : undefined;

describe("recursion: merge sort", () => {
  if (pack === undefined) {
    it("arrays pack must be registered", () => {
      throw new Error("No arrays pack");
    });
  } else if (mergeProgram === undefined) {
    it.todo("arrays pack ships a merge-sort program (no program matched /merge/)");
  } else {
    it(`${mergeProgram.id} matches Array.prototype.sort on random arrays`, () => {
      fc.assert(
        fc.property(numberArrayArb(), (values) => {
          const input = makeArrayInput(pack, values);
          expect(input).toBeDefined();
          if (input === undefined) {
            return;
          }
          const run = runProgram(mergeProgram.source, input, {
            algo: mergeProgram.id,
            packId: pack.id,
          });
          expect(run.status, `merge sort on ${JSON.stringify(values)}`).toBe(
            "completed",
          );
          const result = findNumberArrayField(run.final_state)?.value;
          expect(result).toBeDefined();
          if (result === undefined) {
            return;
          }
          expect(result).toEqual(sortNumbers(values));
          expect(oracleOk(pack.oracle(input, run))).toBe(true);
        }),
        { numRuns: FUZZ_RUNS },
      );
    }, 60_000);

    it("emits call and return events with fn and depth", () => {
      const input = makeArrayInput(pack, [4, 2, 3, 1]);
      expect(input).toBeDefined();
      if (input === undefined) {
        return;
      }
      const run = runProgram(mergeProgram.source, input, {
        algo: mergeProgram.id,
        packId: pack.id,
      });
      const calls = run.events.filter((event) => event.type === "call");
      const returns = run.events.filter((event) => event.type === "return");
      expect(calls.length).toBeGreaterThan(0);
      expect(returns.length).toBeGreaterThan(0);
      for (const event of calls) {
        expect(event.payload["fn"]).toBeTypeOf("string");
        expect(event.payload["depth"]).toBeTypeOf("number");
      }
      for (const event of returns) {
        expect(event.payload["fn"]).toBeTypeOf("string");
        expect(event.payload["depth"]).toBeTypeOf("number");
      }
      const maxDepth = Math.max(
        ...calls.map((event) => Number(event.payload["depth"])),
      );
      expect(maxDepth).toBeLessThanOrEqual(64);
    });
  }
});
