/**
 * Arrays reference programs. Source is TraceScript; notes are keyed by the
 * one-based source line and use `{placeholders}` for values that come from the
 * trace. Notes contain no literal digits.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const bubble: ProgramEntry = {
  id: "bubble_sort",
  title: "Bubble Sort",
  aliases: [
    "bubble sort",
    "bubblesort",
    "bubble",
    "bubble-sort",
    "sinking sort",
  ],
  tags: ["sort", "sorting", "arrays", "array", "compare", "swap"],
  source: source([
    "for end from n-1 down to 1 do",
    "  for i from 0 to end-1 do",
    "    if compare(i, i+1) > 0 then",
    "      swap(i, i+1)",
    "    end",
    "  end",
    "end",
  ]),
  notes: {
    1: "Start a pass that places the largest remaining value at the end.",
    2: "Walk the unsorted prefix from the left.",
    3: "Compare the neighboring values at {i} and {j}.",
    4: "They are out of order, so swap them.",
  },
};

const insertion: ProgramEntry = {
  id: "insertion_sort",
  title: "Insertion Sort",
  aliases: [
    "insertion sort",
    "insertionsort",
    "insertion",
    "insertion-sort",
    "card sort",
  ],
  tags: ["sort", "sorting", "arrays", "array", "compare", "swap"],
  source: source([
    "for i from 1 to n-1 do",
    "  let j = i",
    "  while j > 0 and compare(j-1, j) > 0 do",
    "    swap(j-1, j)",
    "    j = j - 1",
    "  end",
    "end",
  ]),
  notes: {
    1: "Grow the sorted prefix one element at a time.",
    3: "Compare the value at {j} with the value before it and stop when it is in place.",
    4: "Move the smaller value left with a swap.",
  },
};

const merge: ProgramEntry = {
  id: "merge_sort",
  title: "Merge Sort",
  aliases: [
    "merge sort",
    "mergesort",
    "merge",
    "merge-sort",
    "divide and conquer",
  ],
  tags: ["sort", "sorting", "arrays", "array", "compare", "swap", "recursion"],
  rangeParams: ["lo", "hi"],
  source: source([
    "def merge(lo, mid, hi)",
    "  let i = lo",
    "  let j = mid",
    "  while i < mid do",
    "    if compare(i, j) > 0 then",
    "      swap(i, j)",
    "      let k = j",
    "      while k + 1 < hi and compare(k, k+1) > 0 do",
    "        swap(k, k+1)",
    "        k = k + 1",
    "      end",
    "    end",
    "    i = i + 1",
    "  end",
    "end",
    "",
    "def mergeSort(lo, hi)",
    "  if hi - lo <= 1 then return end",
    "  let mid = (lo + hi - ((lo + hi) % 2)) / 2",
    "  mergeSort(lo, mid)",
    "  mergeSort(mid, hi)",
    "  merge(lo, mid, hi)",
    "end",
    "mergeSort(0, n)",
  ]),
  notes: {
    1: "Merge two sorted runs into one sorted run.",
    5: "Compare the front values {left} and {right} of the two runs.",
    6: "The left front is larger, so swap it into the right run.",
    8: "Restore the right run to sorted order by moving the larger value right.",
    9: "Swap the neighboring values with positions {i} and {j}.",
    18: "A run of one value is already sorted.",
    19: "Split the run at its midpoint.",
    24: "Sort the whole array.",
  },
};

const quick: ProgramEntry = {
  id: "quick_sort",
  title: "Quick Sort",
  aliases: [
    "quick sort",
    "quicksort",
    "quick",
    "quick-sort",
    "partition sort",
  ],
  tags: ["sort", "sorting", "arrays", "array", "compare", "swap", "recursion"],
  rangeParams: ["lo", "hi"],
  source: source([
    "def quickSort(lo, hi)",
    "  if lo >= hi then return end",
    "  set_range(lo, hi)",
    "  let boundary = lo",
    "  let pivot = hi",
    "  for scan from lo to hi-1 do",
    "    if compare(scan, pivot) < 0 then",
    "      if boundary != scan then",
    "        swap(boundary, scan)",
    "      end",
    "      boundary = boundary + 1",
    "    end",
    "  end",
    "  if boundary != hi then",
    "    swap(boundary, hi)",
    "  end",
    "  quickSort(lo, boundary - 1)",
    "  quickSort(boundary + 1, hi)",
    "end",
    "quickSort(0, n-1)",
  ]),
  notes: {
    1: "Sort the current window.",
    3: "Mark the current window between {low} and {high}.",
    5: "Use the last value in the window as the pivot.",
    7: "Compare the scanned value {left} with the pivot {right}.",
    9: "Move the smaller value into the boundary position.",
    15: "Place the pivot between the smaller and larger values.",
    17: "Sort the window left of the pivot.",
    18: "Sort the window right of the pivot.",
    20: "Sort the whole array.",
  },
};

const binarySearch: ProgramEntry = {
  id: "binary_search",
  title: "Binary Search",
  aliases: [
    "binary search",
    "binarysearch",
    "binary",
    "bsearch",
    "search",
    "halving search",
  ],
  tags: ["search", "searching", "arrays", "array", "probe", "sorted array"],
  rangeParams: ["low", "high"],
  source: source([
    "let low = 0",
    "let high = n - 1",
    "while low <= high do",
    "  set_range(low, high)",
    "  let mid = (low + high - ((low + high) % 2)) / 2",
    "  let result = probe(mid)",
    "  if result == 0 then",
    "    found(mid)",
    "    return",
    "  end",
    "  if result < 0 then",
    "    low = mid + 1",
    "  else",
    "    high = mid - 1",
    "  end",
    "end",
    "not_found()",
  ]),
  notes: {
    3: "Keep searching while the window is non-empty.",
    4: "The search window narrows to {low} through {high}.",
    5: "Compute the middle position.",
    6: "Probe position {mid}: compare the value {value} with the target {target}.",
    8: "The target is here, so report position {index}.",
    12: "The target is to the right, so move the low edge.",
    14: "The target is to the left, so move the high edge.",
    17: "The window is empty, so the target is absent.",
  },
};

export const arraysPrograms: readonly ProgramEntry[] = [
  bubble,
  insertion,
  merge,
  quick,
  binarySearch,
];
