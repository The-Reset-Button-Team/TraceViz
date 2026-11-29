import type { Trace } from "@traceviz/core";
import { numberAt } from "./array";
import { buildTrace, type DraftEvent } from "./builder";
import { sortingInputSchema, type SortingInput } from "./inputs";
import { sortingInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "mergeSort(lo, hi):",
  "  if hi - lo <= 1: return",
  "  mid = (lo + hi) / 2",
  "  mergeSort(lo, mid)",
  "  mergeSort(mid, hi)",
  "  merge(lo, mid, hi)",
  "merge(lo, mid, hi):",
  "  while i < mid and j < hi:",
  "    if a[i] <= a[j]: take a[i]",
  "    else: take a[j]",
  "  write the merged run back into a[lo:hi]",
] as const;

function merge(
  array: number[],
  lo: number,
  mid: number,
  hi: number,
  events: DraftEvent[],
): void {
  const left: number[] = [];
  const right: number[] = [];
  for (let index = lo; index < mid; index += 1) {
    left.push(numberAt(array, index));
  }
  for (let index = mid; index < hi; index += 1) {
    right.push(numberAt(array, index));
  }

  let leftIndex = 0;
  let rightIndex = 0;
  const merged: number[] = [];
  while (leftIndex < left.length && rightIndex < right.length) {
    const leftValue = numberAt(left, leftIndex);
    const rightValue = numberAt(right, rightIndex);
    events.push({
      type: "compare",
      line: 9,
      payload: {
        i: lo + leftIndex,
        j: mid + rightIndex,
        left: leftValue,
        right: rightValue,
      },
    });
    if (leftValue <= rightValue) {
      merged.push(leftValue);
      leftIndex += 1;
    } else {
      merged.push(rightValue);
      rightIndex += 1;
    }
  }
  while (leftIndex < left.length) {
    merged.push(numberAt(left, leftIndex));
    leftIndex += 1;
  }
  while (rightIndex < right.length) {
    merged.push(numberAt(right, rightIndex));
    rightIndex += 1;
  }

  for (let offset = 0; offset < merged.length; offset += 1) {
    const index = lo + offset;
    const oldValue = numberAt(array, index);
    const newValue = numberAt(merged, offset);
    events.push({
      type: "write",
      line: 11,
      payload: { index, oldValue, newValue },
    });
    array[index] = newValue;
  }
}

function sort(
  array: number[],
  lo: number,
  hi: number,
  events: DraftEvent[],
): void {
  if (hi - lo <= 1) {
    return;
  }
  const mid = Math.floor((lo + hi) / 2);
  sort(array, lo, mid, events);
  sort(array, mid, hi, events);
  merge(array, lo, mid, hi, events);
}

function simulate(input: SortingInput): Trace {
  const array = [...input.array];
  const events: DraftEvent[] = [];
  sort(array, 0, array.length, events);
  return buildTrace({
    algorithm: "merge_sort",
    algorithmVersion: "1.0.0",
    input,
    initialState: { array: [...input.array] },
    events,
  });
}

export const mergeSort: AlgorithmModule = {
  id: "merge_sort",
  title: "Merge Sort",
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
