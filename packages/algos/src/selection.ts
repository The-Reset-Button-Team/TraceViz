import type { Trace } from "@traceviz/core";
import { numberAt } from "./array";
import { buildTrace, type DraftEvent } from "./builder";
import { sortingInputSchema, type SortingInput } from "./inputs";
import { sortingInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "for i = 0 to n - 2:",
  "  min = i",
  "  for j = i + 1 to n - 1:",
  "    if a[j] < a[min]: min = j",
  "  swap a[i], a[min]",
  "return a",
] as const;

function simulate(input: SortingInput): Trace {
  const array = [...input.array];
  const events: DraftEvent[] = [];

  for (let index = 0; index < array.length - 1; index += 1) {
    let minimum = index;
    for (let scan = index + 1; scan < array.length; scan += 1) {
      const left = numberAt(array, scan);
      const right = numberAt(array, minimum);
      events.push({
        type: "compare",
        line: 4,
        payload: { i: scan, j: minimum, left, right },
      });
      if (left < right) {
        minimum = scan;
      }
    }
    if (minimum !== index) {
      const left = numberAt(array, index);
      const right = numberAt(array, minimum);
      events.push({
        type: "swap",
        line: 5,
        payload: {
          i: index,
          j: minimum,
          before: [left, right],
          after: [right, left],
        },
      });
      array[index] = right;
      array[minimum] = left;
    }
  }

  return buildTrace({
    algorithm: "selection_sort",
    algorithmVersion: "1.0.0",
    input,
    initialState: { array: [...input.array] },
    events,
  });
}

export const selectionSort: AlgorithmModule = {
  id: "selection_sort",
  title: "Selection Sort",
  version: "1.0.0",
  pseudocode,
  generate: (input) => simulate(sortingInputSchema.parse(input)),
  invariants: sortingInvariants,
  examples: [
    { array: [5, 1, 4, 2, 8, 3] },
    { array: [] },
    { array: [1] },
    { array: [3, 1, 3, 2] },
  ],
};
