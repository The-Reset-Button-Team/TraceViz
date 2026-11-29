import type { Trace } from "@traceviz/core";
import { numberAt } from "./array";
import { buildTrace, type DraftEvent } from "./builder";
import {
  binarySearchInputSchema,
  type BinarySearchInput,
} from "./inputs";
import { binarySearchInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "low = 0; high = n - 1",
  "while low <= high:",
  "  mid = floor((low + high) / 2)",
  "  if a[mid] == target: return mid",
  "  if a[mid] < target: low = mid + 1",
  "  else: high = mid - 1",
  "return not found",
] as const;

function isSorted(array: readonly number[]): boolean {
  for (let index = 1; index < array.length; index += 1) {
    const previous = array[index - 1];
    const current = array[index];
    if (
      previous === undefined ||
      current === undefined ||
      previous > current
    ) {
      return false;
    }
  }
  return true;
}

function simulate(input: BinarySearchInput): Trace {
  if (!isSorted(input.array)) {
    throw new Error("binary search requires a non-decreasing array");
  }

  const array = [...input.array];
  const target = input.target;
  let low = 0;
  let high = array.length - 1;
  let mid: number | null = null;
  let found: number | null = null;
  const events: DraftEvent[] = [];

  while (low <= high) {
    const nextMid = Math.floor((low + high) / 2);
    events.push({
      type: "set_var",
      line: 3,
      payload: { name: "mid", before: mid, after: nextMid },
    });
    mid = nextMid;
    const value = numberAt(array, mid);
    events.push({
      type: "compare",
      line: 4,
      payload: { i: mid, left: value, right: target },
    });
    if (value === target) {
      events.push({
        type: "set_var",
        line: 4,
        payload: { name: "found", before: found, after: mid },
      });
      found = mid;
      break;
    }
    if (value < target) {
      events.push({
        type: "set_var",
        line: 5,
        payload: { name: "low", before: low, after: mid + 1 },
      });
      low = mid + 1;
    } else {
      events.push({
        type: "set_var",
        line: 6,
        payload: { name: "high", before: high, after: mid - 1 },
      });
      high = mid - 1;
    }
  }

  return buildTrace({
    algorithm: "binary_search",
    algorithmVersion: "1.0.0",
    input,
    initialState: {
      array: [...input.array],
      target,
      vars: {
        low: 0,
        high: array.length - 1,
        mid: null,
        found: null,
      },
    },
    events,
  });
}

export const binarySearch: AlgorithmModule = {
  id: "binary_search",
  title: "Binary Search",
  version: "1.0.0",
  pseudocode,
  generate: (input) => simulate(binarySearchInputSchema.parse(input)),
  invariants: binarySearchInvariants,
  examples: [
    { array: [1, 3, 5, 7], target: 5 },
    { array: [], target: 1 },
    { array: [1], target: 1 },
    { array: [1, 3, 5, 7], target: 4 },
  ],
};
