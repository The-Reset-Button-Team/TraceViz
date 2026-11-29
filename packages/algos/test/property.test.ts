import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateTrace } from "@traceviz/core";
import {
  ALGORITHM_REGISTRY,
  type AlgorithmId,
  type StackQueueOp,
} from "../src/index";
import { SORTING_IDS } from "./helpers";

const integerArray = fc.array(fc.integer({ min: -50, max: 50 }), {
  maxLength: 32,
});

function assertValid(id: AlgorithmId, input: unknown): void {
  const module = ALGORITHM_REGISTRY[id];
  const trace = module.generate(input);
  const result = validateTrace(trace, module.invariants);
  expect(
    result.ok,
    `${id} rejected ${JSON.stringify(input)}: ${
      result.ok ? "" : result.errors.map((error) => error.message).join("; ")
    }`,
  ).toBe(true);
}

describe("sorting properties", () => {
  for (const id of SORTING_IDS) {
    it(`${id} accepts correct traces on random inputs`, () => {
      fc.assert(
        fc.property(integerArray, (array) => {
          assertValid(id, { array });
        }),
        { numRuns: 25 },
      );
    });

    it(`${id} handles empty, single, sorted, reversed, duplicate, and max-size input`, () => {
      const cases: number[][] = [
        [],
        [1],
        [1, 2, 3, 4, 5],
        [5, 4, 3, 2, 1],
        [2, 2, 1, 1, 3, 3],
        Array.from({ length: 64 }, (_, index) => 64 - index),
      ];
      for (const array of cases) {
        assertValid(id, { array });
      }
    });
  }
});

describe("binary search properties", () => {
  const sortedArray = fc
    .array(fc.integer({ min: -100, max: 100 }), { maxLength: 32 })
    .map((array) => [...array].sort((left, right) => left - right));

  it("accepts correct traces on random sorted inputs", () => {
    fc.assert(
      fc.property(sortedArray, fc.integer({ min: -100, max: 100 }), (array, target) => {
        assertValid("binary_search", { array, target });
      }),
      { numRuns: 25 },
    );
  });

  it("handles empty, single, found, not-found, and duplicate targets", () => {
    const cases = [
      { array: [], target: 1 },
      { array: [1], target: 1 },
      { array: [1], target: 2 },
      { array: [1, 3, 5, 7, 9], target: 7 },
      { array: [1, 3, 5, 7, 9], target: 4 },
      { array: [2, 2, 2, 2], target: 2 },
      { array: Array.from({ length: 64 }, (_, index) => index), target: 63 },
    ];
    for (const input of cases) {
      assertValid("binary_search", input);
    }
  });
});

describe("graph properties", () => {
  const nodes = ["A", "B", "C", "D", "E", "F"] as const;
  const edge = fc.tuple(
    fc.constantFrom(...nodes),
    fc.constantFrom(...nodes),
  );
  const graph = fc.array(edge, { maxLength: 12 }).map((edges) => ({
    nodes: [...nodes],
    edges: edges.map(([source, target]) => [source, target] as [string, string]),
    start: "A",
  }));

  for (const id of ["bfs", "dfs"] as const) {
    it(`${id} accepts correct traces on random graphs`, () => {
      fc.assert(
        fc.property(graph, (input) => {
          assertValid(id, input);
        }),
        { numRuns: 25 },
      );
    });

    it(`${id} handles single-node, disconnected, cyclic, and diamond graphs`, () => {
      const cases = [
        { nodes: ["A"], edges: [], start: "A" },
        {
          nodes: ["A", "B", "C"],
          edges: [["A", "B"]],
          start: "A",
        },
        {
          nodes: ["A", "B", "C"],
          edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "A"],
          ],
          start: "A",
        },
        {
          nodes: ["A", "B", "C", "D"],
          edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
            ["C", "D"],
          ],
          start: "A",
        },
      ];
      for (const input of cases) {
        assertValid(id, input);
      }
    });
  }
});

describe("stack and queue properties", () => {
  function buildOps(
    flags: readonly boolean[],
    kind: "stack" | "queue",
  ): StackQueueOp[] {
    let size = 0;
    const ops: StackQueueOp[] = [];
    for (const shouldPush of flags) {
      if (shouldPush || size === 0) {
        ops.push({
          op: kind === "stack" ? "push" : "enqueue",
          value: size,
        });
        size += 1;
      } else {
        ops.push({ op: kind === "stack" ? "pop" : "dequeue" });
        size -= 1;
      }
    }
    return ops;
  }

  const flags = fc.array(fc.boolean(), { maxLength: 40 });

  for (const kind of ["stack", "queue"] as const) {
    it(`${kind} accepts correct traces on random operation sequences`, () => {
      fc.assert(
        fc.property(flags, (sequence) => {
          assertValid("stack_queue", {
            kind,
            ops: buildOps(sequence, kind),
          });
        }),
        { numRuns: 25 },
      );
    });

    it(`${kind} handles empty, push-only, and interleaved operations`, () => {
      const cases = [
        [],
        [true, true, true, true, true, true],
        [true, false, true, false, true, true, false],
      ];
      for (const sequence of cases) {
        assertValid("stack_queue", {
          kind,
          ops: buildOps(sequence, kind),
        });
      }
    });
  }
});
