import {
  validateTrace,
  type Trace,
  type ValidatedTrace,
} from "@traceviz/core";
import {
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "../src/index";

export const SORTING_IDS = [
  "bubble_sort",
  "selection_sort",
  "insertion_sort",
  "merge_sort",
  "quick_sort",
] as const satisfies readonly AlgorithmId[];

export const REPRESENTATIVE_INPUTS = {
  bubble_sort: { array: [5, 1, 4, 2, 8, 3] },
  selection_sort: { array: [5, 1, 4, 2, 8, 3] },
  insertion_sort: { array: [5, 1, 4, 2, 8, 3] },
  merge_sort: { array: [5, 1, 4, 2, 8, 3] },
  quick_sort: { array: [5, 1, 4, 2, 8, 3] },
  binary_search: { array: [1, 3, 5, 7, 9, 11], target: 7 },
  bfs: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      ["A", "B"],
      ["A", "C"],
      ["B", "D"],
      ["C", "D"],
      ["D", "E"],
    ],
    start: "A",
  },
  dfs: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      ["A", "B"],
      ["A", "C"],
      ["B", "D"],
      ["C", "D"],
      ["D", "E"],
    ],
    start: "A",
  },
  stack_queue: {
    kind: "stack",
    ops: [
      { op: "push", value: 1 },
      { op: "push", value: 2 },
      { op: "pop" },
      { op: "push", value: 3 },
      { op: "pop" },
    ],
  },
} as const satisfies Record<AlgorithmId, unknown>;

export function representativeTrace(id: AlgorithmId): Trace {
  const module = ALGORITHM_REGISTRY[id];
  return module.generate(REPRESENTATIVE_INPUTS[id]);
}

export function validatedTrace(id: AlgorithmId): ValidatedTrace {
  const module = ALGORITHM_REGISTRY[id];
  const trace = representativeTrace(id);
  const result = validateTrace(trace, module.invariants);
  if (!result.ok) {
    throw new Error(
      `${id} representative trace is invalid: ${result.errors
        .map((error) => error.message)
        .join("; ")}`,
    );
  }
  return result;
}
