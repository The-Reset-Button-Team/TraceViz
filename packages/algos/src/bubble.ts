import type { Trace } from "@traceviz/core";
import { numberAt } from "./array";
import { buildTrace, type DraftEvent } from "./builder";
import { sortingInputSchema, type SortingInput } from "./inputs";
import { sortingInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "for end = n - 1 down to 1:",
  "  for i = 0 to end - 1:",
  "    if a[i] > a[i + 1]:",
  "      swap a[i], a[i + 1]",
  "return a",
] as const;

function simulate(input: SortingInput): Trace {
  const array = [...input.array];
  const events: DraftEvent[] = [];

  for (let end = array.length - 1; end > 0; end -= 1) {
    for (let index = 0; index < end; index += 1) {
      const left = numberAt(array, index);
      const right = numberAt(array, index + 1);
      events.push({
        type: "compare",
        line: 3,
        payload: { i: index, j: index + 1, left, right },
      });
      if (left > right) {
        events.push({
          type: "swap",
          line: 4,
          payload: {
            i: index,
            j: index + 1,
            before: [left, right],
            after: [right, left],
          },
        });
        array[index] = right;
        array[index + 1] = left;
      }
    }
  }

  return buildTrace({
    algorithm: "bubble_sort",
    algorithmVersion: "1.0.0",
    input,
    initialState: { array: [...input.array] },
    events,
  });
}

export const bubbleSort: AlgorithmModule = {
  id: "bubble_sort",
  title: "Bubble Sort",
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
