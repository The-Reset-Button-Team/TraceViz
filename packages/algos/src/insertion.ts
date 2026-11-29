import type { Trace } from "@traceviz/core";
import { numberAt } from "./array";
import { buildTrace, type DraftEvent } from "./builder";
import { sortingInputSchema, type SortingInput } from "./inputs";
import { sortingInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "for i = 1 to n - 1:",
  "  j = i",
  "  while j > 0 and a[j - 1] > a[j]:",
  "    swap a[j - 1], a[j]",
  "    j = j - 1",
  "return a",
] as const;

function simulate(input: SortingInput): Trace {
  const array = [...input.array];
  const events: DraftEvent[] = [];

  for (let index = 1; index < array.length; index += 1) {
    let cursor = index;
    while (cursor > 0) {
      const left = numberAt(array, cursor - 1);
      const right = numberAt(array, cursor);
      events.push({
        type: "compare",
        line: 3,
        payload: { i: cursor - 1, j: cursor, left, right },
      });
      if (left <= right) {
        break;
      }
      events.push({
        type: "swap",
        line: 4,
        payload: {
          i: cursor - 1,
          j: cursor,
          before: [left, right],
          after: [right, left],
        },
      });
      array[cursor - 1] = right;
      array[cursor] = left;
      cursor -= 1;
    }
  }

  return buildTrace({
    algorithm: "insertion_sort",
    algorithmVersion: "1.0.0",
    input,
    initialState: { array: [...input.array] },
    events,
  });
}

export const insertionSort: AlgorithmModule = {
  id: "insertion_sort",
  title: "Insertion Sort",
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
