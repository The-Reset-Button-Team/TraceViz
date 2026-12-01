import type { ReferenceProgram } from "./types";

/**
 * Reference bubble sort. `n` is the array length on every run. The loop
 * variable is named `end` to match the contract's sample program.
 */
export const bubbleSortProgram: ReferenceProgram = {
  id: "bubble_sort",
  title: "Bubble sort",
  rangeParams: null,
  source: [
    "# Bubble sort: shrink the unsorted suffix one position at a time.",
    "# compare(i, j) returns -1, 0 or 1; swap(i, j) exchanges the pair.",
    "for end from n - 1 down to 1 do",
    "  for i from 0 to end - 1 do",
    "    if compare(i, i + 1) > 0 then",
    "      swap(i, i + 1)",
    "    end",
    "  end",
    "  mark_sorted(end)",
    "end",
    "mark_sorted(0)",
  ].join("\n"),
};
