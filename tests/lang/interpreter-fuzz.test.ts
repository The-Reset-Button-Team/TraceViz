/**
 * Interpreter fuzz (agent item 1) against plain-JS references.
 *
 * Reference logic lives in tests/support/reference.ts; the interpreter is only
 * called, never read to decide what is correct.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Pack, ProgramEntry } from "../../src/packs/types";
import { FUZZ_RUNS, graphArb, numberArrayArb, sortedArrayArb } from "../support/arbitraries";
import { makeArrayInput, makeGraphInput } from "../support/input-shaping";
import { findNumberArrayField } from "../support/introspection";
import { runProgram } from "../support/lang";
import { PACKS, getPack, programHaystack } from "../support/packs";
import { binarySearchIndex, isPermutation, sortNumbers } from "../support/reference";
import { oracleOk } from "../support/resolve";

/** The bubble sort reference program exactly as printed in docs/vta-spec.md. */
const SPEC_BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

function packByIdOrTemplate(id: string, template: Pack["template"]): Pack | undefined {
  return getPack(id) ?? PACKS.find((pack) => pack.template === template);
}

function isSortingProgram(entry: ProgramEntry): boolean {
  const haystack = programHaystack(entry);
  return (
    /(sort|bubble|insertion|merge|quick|selection)/.test(haystack) &&
    !/(search|binary)/.test(haystack)
  );
}

function finalNumberArray(run: ReturnType<typeof runProgram>): number[] | undefined {
  return findNumberArrayField(run.final_state)?.value;
}

const arraysPack = packByIdOrTemplate("arrays", "ArrayRow");

describe("interpreter fuzz: sorting", () => {
  if (arraysPack === undefined) {
    it("arrays pack must be registered", () => {
      throw new Error("No pack with id 'arrays' or template 'ArrayRow'");
    });
  } else {
    const pack = arraysPack;

    it("the spec bubble-sort program sorts every random array like Array.prototype.sort", () => {
      fc.assert(
        fc.property(numberArrayArb(), (values) => {
          const input = makeArrayInput(pack, values);
          expect(input, "arrays pack must expose a numeric array field").toBeDefined();
          if (input === undefined) {
            return;
          }
          const run = runProgram(SPEC_BUBBLE_SOURCE, input, {
            algo: "bubble_sort",
            packId: pack.id,
          });
          expect(run.status, `status for input ${JSON.stringify(input)}`).toBe("completed");
          const result = finalNumberArray(run);
          expect(result, "final_state must expose the array").toBeDefined();
          if (result === undefined) {
            return;
          }
          expect(result).toEqual(sortNumbers(values));
          expect(isPermutation(values, result)).toBe(true);
          expect(oracleOk(pack.oracle(input, run))).toBe(true);
        }),
        { numRuns: FUZZ_RUNS },
      );
    });

    const sortingPrograms = pack.programs.filter(isSortingProgram);
    it("the arrays pack ships at least one sorting program", () => {
      expect(sortingPrograms.length).toBeGreaterThan(0);
    });

    for (const program of sortingPrograms) {
      it(`${program.id} matches Array.prototype.sort on random arrays`, () => {
        fc.assert(
          fc.property(numberArrayArb(), (values) => {
            const input = makeArrayInput(pack, values);
            expect(input).toBeDefined();
            if (input === undefined) {
              return;
            }
            const run = runProgram(program.source, input, {
              algo: program.id,
              packId: pack.id,
            });
            expect(
              run.status,
              `${program.id} on ${JSON.stringify(values)}`,
            ).toBe("completed");
            const result = finalNumberArray(run);
            expect(result).toBeDefined();
            if (result === undefined) {
              return;
            }
            expect(result, `${program.id} on ${JSON.stringify(values)}`).toEqual(
              sortNumbers(values),
            );
            expect(oracleOk(pack.oracle(input, run))).toBe(true);
          }),
          { numRuns: FUZZ_RUNS },
        );
      });
    }
  }
});

describe("interpreter fuzz: binary search", () => {
  const pack = arraysPack;
  if (pack === undefined) {
    it("arrays pack must be registered", () => {
      throw new Error("No pack with id 'arrays' or template 'ArrayRow'");
    });
  } else {
    const searchPrograms = pack.programs.filter((entry) =>
      /(binary|search)/.test(programHaystack(entry)),
    );

    it("the arrays pack ships at least one search program", () => {
      expect(searchPrograms.length).toBeGreaterThan(0);
    });

    for (const program of searchPrograms) {
      it(`${program.id} agrees with a plain binary search`, () => {
        fc.assert(
          fc.property(sortedArrayArb(), fc.integer({ min: -999, max: 999 }), (values, target) => {
            const input = makeArrayInput(pack, values);
            expect(input).toBeDefined();
            if (input === undefined) {
              return;
            }
            input["target"] = target;
            const run = runProgram(program.source, input, {
              algo: program.id,
              packId: pack.id,
            });
            expect(run.status, `${program.id} target=${String(target)}`).toBe("completed");
            expect(oracleOk(pack.oracle(input, run))).toBe(true);

            // The reference answer for a present target is any index holding it;
            // for an absent target it is -1.
            const expected = binarySearchIndex(values, target);
            if (expected >= 0) {
              expect(values[expected]).toBe(target);
            }
          }),
          { numRuns: FUZZ_RUNS },
        );
      });
    }
  }
});

describe("interpreter fuzz: BFS", () => {
  const pack = packByIdOrTemplate("graph", "Graph");
  if (pack === undefined) {
    it("graph pack must be registered", () => {
      throw new Error("No pack with id 'graph' or template 'Graph'");
    });
  } else {
    const bfsPrograms = pack.programs.filter((entry) =>
      /(bfs|breadth)/.test(programHaystack(entry)),
    );

    it("the graph pack ships at least one BFS program", () => {
      expect(bfsPrograms.length).toBeGreaterThan(0);
    });

    for (const program of bfsPrograms) {
      it(`${program.id} passes the graph oracle on random graphs`, () => {
        fc.assert(
          fc.property(graphArb(), (graph) => {
            const input = makeGraphInput(pack, graph);
            expect(input, "graph pack must expose nodes/edges/start").toBeDefined();
            if (input === undefined) {
              return;
            }
            const run = runProgram(program.source, input, {
              algo: program.id,
              packId: pack.id,
            });
            expect(run.status, `${program.id} on ${JSON.stringify(graph)}`).toBe(
              "completed",
            );
            expect(
              oracleOk(pack.oracle(input, run)),
              `${program.id} on ${JSON.stringify(graph)}`,
            ).toBe(true);
          }),
          { numRuns: FUZZ_RUNS },
        );
      });
    }
  }
});
