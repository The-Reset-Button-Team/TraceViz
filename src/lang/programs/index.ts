import { binarySearchProgram } from "./binary_search";
import { bfsProgram } from "./bfs";
import { bubbleSortProgram } from "./bubble_sort";
import type { ReferenceProgram } from "./types";

export { binarySearchProgram, bfsProgram, bubbleSortProgram };
export type { ReferenceProgram };

/** Reference programs used by the language tests and as documentation. */
export const referencePrograms: readonly ReferenceProgram[] = [
  bubbleSortProgram,
  binarySearchProgram,
  bfsProgram,
];
