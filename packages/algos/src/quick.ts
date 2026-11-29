import type { Trace } from "@traceviz/core";
import { numberAt } from "./array";
import { buildTrace, type DraftEvent } from "./builder";
import { sortingInputSchema, type SortingInput } from "./inputs";
import { sortingInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "quickSort(lo, hi):",
  "  if lo >= hi: return",
  "  pivot = a[hi]",
  "  for j = lo to hi - 1:",
  "    if a[j] < pivot: swap a[i], a[j]; i = i + 1",
  "  swap a[i], a[hi]",
  "  quickSort(lo, i - 1), quickSort(i + 1, hi)",
] as const;

function sort(
  array: number[],
  lo: number,
  hi: number,
  events: DraftEvent[],
): void {
  if (lo >= hi) {
    return;
  }
  const pivot = numberAt(array, hi);
  let boundary = lo;
  for (let scan = lo; scan < hi; scan += 1) {
    const value = numberAt(array, scan);
    events.push({
      type: "compare",
      line: 5,
      payload: { i: scan, j: hi, left: value, right: pivot },
    });
    if (value < pivot) {
      if (boundary !== scan) {
        const left = numberAt(array, boundary);
        events.push({
          type: "swap",
          line: 5,
          payload: {
            i: boundary,
            j: scan,
            before: [left, value],
            after: [value, left],
          },
        });
        array[boundary] = value;
        array[scan] = left;
      }
      boundary += 1;
    }
  }
  if (boundary !== hi) {
    const left = numberAt(array, boundary);
    const right = numberAt(array, hi);
    events.push({
      type: "swap",
      line: 6,
      payload: {
        i: boundary,
        j: hi,
        before: [left, right],
        after: [right, left],
      },
    });
    array[boundary] = right;
    array[hi] = left;
  }
  sort(array, lo, boundary - 1, events);
  sort(array, boundary + 1, hi, events);
}

function simulate(input: SortingInput): Trace {
  const array = [...input.array];
  const events: DraftEvent[] = [];
  sort(array, 0, array.length - 1, events);
  return buildTrace({
    algorithm: "quick_sort",
    algorithmVersion: "1.0.0",
    input,
    initialState: { array: [...input.array] },
    events,
  });
}

export const quickSort: AlgorithmModule = {
  id: "quick_sort",
  title: "Quick Sort",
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
