import { describe, expect, it } from "vitest";
import { validateTrace } from "@traceviz/core";
import {
  ALGORITHM_IDS,
  ALGORITHM_REGISTRY,
  ALGORITHMS,
  getAlgorithm,
  requireAlgorithm,
} from "../src/index";

describe("algorithm registry", () => {
  it("registers exactly the nine DSA algorithms", () => {
    expect([...ALGORITHM_IDS].sort()).toEqual([
      "bfs",
      "binary_search",
      "bubble_sort",
      "dfs",
      "insertion_sort",
      "merge_sort",
      "quick_sort",
      "selection_sort",
      "stack_queue",
    ]);
    expect(ALGORITHMS).toHaveLength(9);
  });

  it("keeps registry keys, ids, pseudocode, and examples consistent", () => {
    for (const id of ALGORITHM_IDS) {
      const algorithm = ALGORITHM_REGISTRY[id];
      expect(algorithm.id).toBe(id);
      expect(algorithm.title.length).toBeGreaterThan(0);
      expect(algorithm.pseudocode.length).toBeGreaterThan(0);
      expect(algorithm.examples.length).toBeGreaterThan(0);
      for (const example of algorithm.examples) {
        const trace = algorithm.generate(example);
        const result = validateTrace(trace, algorithm.invariants);
        expect(result.ok, `${id} example failed`).toBe(true);
      }
    }
  });

  it("resolves algorithms by id and rejects unknown ids", () => {
    expect(requireAlgorithm("bubble_sort").id).toBe("bubble_sort");
    expect(getAlgorithm("nope")).toBeUndefined();
    expect(() => requireAlgorithm("nope")).toThrow("unknown algorithm");
  });
});
