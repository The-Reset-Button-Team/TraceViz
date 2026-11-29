import type { AlgorithmModule } from "./types";
import { bfs } from "./bfs";
import { binarySearch } from "./binary-search";
import { bubbleSort } from "./bubble";
import { dfs } from "./dfs";
import { insertionSort } from "./insertion";
import { mergeSort } from "./merge";
import { quickSort } from "./quick";
import { selectionSort } from "./selection";
import { stackQueue } from "./stack-queue";

export const ALGORITHM_REGISTRY = {
  bubble_sort: bubbleSort,
  selection_sort: selectionSort,
  insertion_sort: insertionSort,
  merge_sort: mergeSort,
  quick_sort: quickSort,
  binary_search: binarySearch,
  bfs,
  dfs,
  stack_queue: stackQueue,
} as const satisfies Record<string, AlgorithmModule>;

export type AlgorithmId = keyof typeof ALGORITHM_REGISTRY;

export const ALGORITHM_IDS = Object.keys(
  ALGORITHM_REGISTRY,
) as AlgorithmId[];

export const ALGORITHMS: readonly AlgorithmModule[] =
  Object.values(ALGORITHM_REGISTRY);

export function getAlgorithm(
  id: string,
): AlgorithmModule | undefined {
  return ALGORITHM_REGISTRY[id as AlgorithmId];
}

export function requireAlgorithm(id: string): AlgorithmModule {
  const algorithm = getAlgorithm(id);
  if (algorithm === undefined) {
    throw new Error(`unknown algorithm ${JSON.stringify(id)}`);
  }
  return algorithm;
}

for (const [id, algorithm] of Object.entries(ALGORITHM_REGISTRY)) {
  if (algorithm.id !== id) {
    throw new Error(
      `registry key ${JSON.stringify(id)} does not match algorithm id ${JSON.stringify(algorithm.id)}`,
    );
  }
}
