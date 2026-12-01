/**
 * Edge cases (agent item 11): empty, single, duplicates, sorted, reversed and
 * disconnected graph.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../src/packs/types";
import { EDGE_CASE_ARRAYS } from "./support/arbitraries";
import { makeArrayInput, makeGraphInput } from "./support/input-shaping";
import { findNumberArrayField } from "./support/introspection";
import { runProgram } from "./support/lang";
import { PACKS, findProgram } from "./support/packs";
import {
  bfsDistances as bfsReference,
  containsValue,
  sortNumbers,
  type GraphSpec,
} from "./support/reference";
import { oracleOk } from "./support/resolve";

const SPEC_BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

function packByTemplate(template: Pack["template"]): Pack | undefined {
  return PACKS.find((pack) => pack.template === template);
}

const arrays = packByTemplate("ArrayRow");

describe("arrays: edge cases", () => {
  if (arrays === undefined) {
    it("arrays pack must be registered", () => {
      throw new Error("missing arrays pack");
    });
  } else {
    const pack = arrays;

    for (const values of EDGE_CASE_ARRAYS) {
      it(`sorting handles ${JSON.stringify(values)}`, () => {
        const input = makeArrayInput(pack, values);
        expect(input).toBeDefined();
        if (input === undefined) {
          return;
        }
        const run = runProgram(SPEC_BUBBLE_SOURCE, input, {
          algo: "bubble_sort",
          pack,
        });
        expect(run.status, JSON.stringify(values)).toBe("completed");
        const result = findNumberArrayField(run.final_state)?.value;
        expect(result).toEqual(sortNumbers(values));
        expect(oracleOk(pack.oracle(input, run))).toBe(true);
      });
    }

    const searchProgram = findProgram(pack, /(binary|search)/);
    if (searchProgram === undefined) {
      it.todo("arrays pack ships a binary-search program");
    } else {
      const sorted = [-2, 0, 0, 3, 5];
      const cases: ReadonlyArray<{ values: number[]; target: number }> = [
        { values: [], target: 1 },
        { values: [7], target: 7 },
        { values: [7], target: 6 },
        { values: sorted, target: 3 },
        { values: sorted, target: 0 },
        { values: sorted, target: -2 },
        { values: sorted, target: 5 },
        { values: sorted, target: 4 },
        { values: sorted, target: -9 },
        { values: sorted, target: 9 },
      ];
      for (const testCase of cases) {
        it(`binary search ${JSON.stringify(testCase.values)} for ${String(testCase.target)}`, () => {
          const input = makeArrayInput(pack, testCase.values);
          expect(input).toBeDefined();
          if (input === undefined) {
            return;
          }
          input["target"] = testCase.target;
          const run = runProgram(searchProgram.source, input, {
            algo: searchProgram.id,
            pack,
          });
          expect(run.status).toBe("completed");
          expect(oracleOk(pack.oracle(input, run))).toBe(true);
          const present = containsValue(testCase.values, testCase.target);
          const found = run.events.filter((event) => event.type === "found");
          const notFound = run.events.filter((event) => event.type === "not_found");
          if (present) {
            expect(found.length, "present target must emit found").toBeGreaterThan(0);
          } else {
            expect(notFound.length, "absent target must emit not_found").toBeGreaterThan(0);
          }
        });
      }
    }
  }
});

describe("graph: disconnected input", () => {
  const pack = packByTemplate("Graph");
  const bfsProgram = pack ? findProgram(pack, /(bfs|breadth)/) : undefined;
  if (pack === undefined) {
    it("graph pack must be registered", () => {
      throw new Error("missing graph pack");
    });
  } else if (bfsProgram === undefined) {
    it.todo("graph pack ships a BFS program");
  } else {
    it("visits exactly the reachable component", () => {
      const graph: GraphSpec = {
        nodes: ["A", "B", "C", "D"],
        edges: [
          ["A", "B"],
          ["C", "D"],
        ],
        start: "A",
      };
      const input = makeGraphInput(pack, graph);
      expect(input, "graph pack must expose nodes/edges/start").toBeDefined();
      if (input === undefined) {
        return;
      }
      const run = runProgram(bfsProgram.source, input, {
        algo: bfsProgram.id,
        pack,
      });
      expect(run.status).toBe("completed");
      expect(oracleOk(pack.oracle(input, run))).toBe(true);
      const visited = new Set(
        run.events
          .filter((event) => event.type === "visit")
          .map((event) => String(event.payload["node"])),
      );
      expect([...visited].sort()).toEqual(["A", "B"]);
      expect(Object.keys(bfsReference(graph, "A")).sort()).toEqual(["A", "B"]);
    });

    it("handles a single-node graph", () => {
      const graph: GraphSpec = { nodes: ["A"], edges: [], start: "A" };
      const input = makeGraphInput(pack, graph);
      expect(input).toBeDefined();
      if (input === undefined) {
        return;
      }
      const run = runProgram(bfsProgram.source, input, {
        algo: bfsProgram.id,
        pack,
      });
      expect(run.status).toBe("completed");
      expect(oracleOk(pack.oracle(input, run))).toBe(true);
    });
  }
});
