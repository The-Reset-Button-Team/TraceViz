import type { ReferenceProgram } from "./types";

/**
 * Reference binary search. `n` is the array length and `target` is the value
 * to find. The probe window is announced with set_range so the trace can draw
 * it, and the run stops as soon as the target is found.
 */
export const binarySearchProgram: ReferenceProgram = {
  id: "binary_search",
  title: "Binary search",
  rangeParams: null,
  source: [
    "# Binary search: keep a half-open window [low, high] of candidates.",
    "let low = 0",
    "let high = n - 1",
    "set_range(low, high)",
    "while low <= high do",
    "  let mid = (low + high) / 2",
    "  let cmp = probe(mid)",
    "  if cmp == 0 then",
    "    found(mid)",
    "    return",
    "  end",
    "  if cmp < 0 then",
    "    low = mid + 1",
    "  else",
    "    high = mid - 1",
    "  end",
    "  set_range(low, high)",
    "end",
    "not_found()",
  ].join("\n"),
};
