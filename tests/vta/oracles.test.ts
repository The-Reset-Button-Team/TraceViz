/**
 * Oracle contract (agent item 4, spec section 5).
 * Oracles are independent of src/lang and are judged against plain references.
 * Accepted signatures are recorded in docs/HANDOFF.md.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FUZZ_RUNS, graphArb, numberArrayArb, sortedArrayArb } from "../support/arbitraries";
import {
  binarySearchIndex,
  containsValue,
  isPermutation,
  isSorted,
  sortNumbers,
  type GraphSpec,
} from "../support/reference";
import { oracleOk } from "../support/resolve";
import {
  bfsDistances,
  binarySearchOracle,
  isSortedPermutation,
} from "../support/vta";
import { bfsDistances as bfsDistancesReference } from "../support/reference";

describe("isSortedPermutation", () => {
  it("accepts sorted permutations of random arrays", () => {
    fc.assert(
      fc.property(numberArrayArb(), (values) => {
        expect(oracleOk(isSortedPermutation(values, sortNumbers(values)))).toBe(
          true,
        );
      }),
      { numRuns: FUZZ_RUNS },
    );
  });

  it("rejects unsorted results", () => {
    const unsorted = [3, 1, 2];
    expect(isSorted(unsorted)).toBe(false);
    expect(oracleOk(isSortedPermutation(unsorted, unsorted))).toBe(false);
  });

  it("rejects a dropped value (not a permutation)", () => {
    expect(oracleOk(isSortedPermutation([3, 1, 2], [1, 2]))).toBe(false);
    expect(isPermutation([3, 1, 2], [1, 2])).toBe(false);
  });

  it("rejects a duplicated value (not a permutation)", () => {
    expect(oracleOk(isSortedPermutation([3, 1, 2], [1, 1, 2]))).toBe(false);
  });

  it("accepts an empty array and a single element", () => {
    expect(oracleOk(isSortedPermutation([], []))).toBe(true);
    expect(oracleOk(isSortedPermutation([7], [7]))).toBe(true);
  });
});

describe("binarySearchOracle", () => {
  it("returns an index holding the target when it is present", () => {
    fc.assert(
      fc.property(sortedArrayArb(), fc.integer({ min: -999, max: 999 }), (sorted, target) => {
        const expected = binarySearchIndex(sorted, target);
        const actual = Number(binarySearchOracle(sorted, target));
        if (expected < 0) {
          expect(actual, `absent target ${String(target)}`).toBe(-1);
          return;
        }
        expect(actual, `present target ${String(target)}`).toBeGreaterThanOrEqual(0);
        expect(sorted[actual], `returned index for ${String(target)}`).toBe(target);
      }),
      { numRuns: FUZZ_RUNS },
    );
  });

  it("returns -1 exactly when the target is absent", () => {
    fc.assert(
      fc.property(sortedArrayArb(), fc.integer({ min: -999, max: 999 }), (sorted, target) => {
        const absent = !containsValue(sorted, target);
        // The reference lower bound and the "not found" result must agree.
        expect(binarySearchIndex(sorted, target) < 0).toBe(absent);
        expect(Number(binarySearchOracle(sorted, target)) === -1).toBe(absent);
      }),
      { numRuns: FUZZ_RUNS },
    );
  });

  it("handles empty and single-element arrays", () => {
    expect(Number(binarySearchOracle([], 5))).toBe(-1);
    expect(Number(binarySearchOracle([7], 7))).toBe(0);
    expect(Number(binarySearchOracle([7], 6))).toBe(-1);
  });
});

describe("bfsDistances", () => {
  it("equals a textbook BFS on random directed graphs", () => {
    fc.assert(
      fc.property(graphArb(), (graph: GraphSpec) => {
        const expected = bfsDistancesReference(graph, graph.start);
        const actual = normalize(bfsDistances(graph, graph.start));
        for (const [node, distance] of Object.entries(expected)) {
          expect(actual[node], `distance to ${node} in ${JSON.stringify(graph)}`).toBe(
            distance,
          );
        }
        for (const [node, distance] of Object.entries(actual)) {
          if (Number.isFinite(distance) && distance >= 0) {
            expect(
              expected[node],
              `oracle reported an unreachable distance for ${node}: ${JSON.stringify(graph)}`,
            ).toBe(distance);
          }
        }
      }),
      { numRuns: FUZZ_RUNS },
    );
  });

  it("returns distance 0 for the start node alone", () => {
    const distances = normalize(
      bfsDistances({ nodes: ["A"], edges: [], start: "A" }, "A"),
    );
    expect(distances["A"]).toBe(0);
  });

  it("does not reach disconnected nodes", () => {
    const graph: GraphSpec = {
      nodes: ["A", "B", "C", "D"],
      edges: [
        ["A", "B"],
        ["C", "D"],
      ],
      start: "A",
    };
    const expected = bfsDistancesReference(graph, "A");
    expect(expected).toEqual({ A: 0, B: 1 });
    const actual = normalize(bfsDistances(graph, "A"));
    expect(actual["A"]).toBe(0);
    expect(actual["B"]).toBe(1);
    const disconnected = actual["C"];
    if (disconnected !== undefined) {
      expect(Number.isFinite(disconnected) && disconnected >= 0).toBe(false);
    }
  });
});

function normalize(value: unknown): Record<string, number> {
  if (value instanceof Map) {
    const out: Record<string, number> = {};
    for (const [key, distance] of value) {
      out[String(key)] = Number(distance);
    }
    return out;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, number> = {};
    for (const [key, distance] of Object.entries(value as Record<string, unknown>)) {
      out[key] = Number(distance);
    }
    return out;
  }
  throw new Error(`bfsDistances must return a Map or object, got ${String(value)}`);
}
