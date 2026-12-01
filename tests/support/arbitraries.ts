import * as fc from "fast-check";
import type { GraphSpec } from "./reference";

export const FUZZ_RUNS = 200;

export function numberArrayArb(
  maxLength = 32,
  minValue = -999,
  maxValue = 999,
): fc.Arbitrary<number[]> {
  return fc.array(fc.integer({ min: minValue, max: maxValue }), {
    maxLength,
  });
}

export function sortedArrayArb(maxLength = 32): fc.Arbitrary<number[]> {
  return numberArrayArb(maxLength).map((values) =>
    [...values].sort((a, b) => a - b),
  );
}

export function graphArb(): fc.Arbitrary<GraphSpec> {
  return fc
    .tuple(
      fc.integer({ min: 2, max: 8 }),
      fc.array(
        fc.tuple(
          fc.integer({ min: 0, max: 7 }),
          fc.integer({ min: 0, max: 7 }),
        ),
        { maxLength: 20 },
      ),
    )
    .map(([count, rawEdges]) => {
      const nodes = Array.from({ length: count }, (_, index) =>
        String.fromCharCode(65 + index),
      );
      const seen = new Set<string>();
      const edges: [string, string][] = [];
      for (const [fromIndex, toIndex] of rawEdges) {
        const from = nodes[fromIndex];
        const to = nodes[toIndex];
        if (from === undefined || to === undefined || from === to) {
          continue;
        }
        const key = `${from}->${to}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([from, to]);
        }
      }
      const start = nodes[0] ?? "A";
      return { nodes, edges, start };
    });
}

/** A deterministic small set of edge-case arrays shared by several suites. */
export const EDGE_CASE_ARRAYS: readonly number[][] = [
  [],
  [7],
  [3, 3, 1, 1, 2],
  [1, 2, 3, 4, 5],
  [5, 4, 3, 2, 1],
  [0, -1, 0, -1],
];
