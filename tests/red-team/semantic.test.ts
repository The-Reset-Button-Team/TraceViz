/**
 * Semantic attacks: internally consistent runs that are the wrong algorithm,
 * or right answers reached the wrong way.
 *
 * These use the pack oracles directly (the postcondition stage), because that
 * is the layer responsible for judging correctness independent of replay.
 */

import { describe, expect, it } from "vitest";
import type { Input, Run } from "../../src/vta/types";
import {
  requirePack,
  requireProgram,
  runOnce,
} from "./helpers";

const arrays = requirePack("arrays");
const graph = requirePack("graph");
const bubble = requireProgram(arrays, "bubble_sort");
const search = requireProgram(arrays, "binary_search");
const bfs = requireProgram(graph, "graph_bfs");
const dfs = requireProgram(graph, "graph_dfs");

function oracleOk(pack: typeof arrays, input: Input, run: Run): boolean {
  return pack.oracle(input, run).ok;
}

const GRAPH_INPUT: Input = {
  nodes: ["A", "B", "C", "D"],
  edges: [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
  ],
  start: "A",
};

describe("semantic attacks: searching", () => {
  it("accepts a binary search with a wrong (linear) mid when the answer is right", () => {
    // The contract only requires learner code to return a truthful index and a
    // monotone window; it does not require the exact midpoint.
    const source = [
      "let low = 0",
      "let high = n - 1",
      "while low <= high do",
      "  set_range(low, high)",
      "  let result = probe(low)",
      "  if result == 0 then",
      "    found(low)",
      "    return",
      "  end",
      "  low = low + 1",
      "end",
      "not_found()",
    ].join("\n");
    const input: Input = { arr: [1, 3, 5, 7, 9], target: 7 };
    const run = runOnce(arrays, search, source, input);
    expect(run.status).toBe("completed");
    expect(oracleOk(arrays, input, run)).toBe(true);

    const probes = run.events.filter((event) => event.type === "probe");
    const trueMid = Math.floor((0 + 4) / 2);
    expect(probes.some((event) => event.payload["mid"] !== trueMid)).toBe(true);
  });

  it("rejects a search that reports a found index not holding the target", () => {
    // `found(0)` on a target at index 3: replay is clean but the answer is false.
    const source = ["found(0)"].join("\n");
    const input: Input = { arr: [1, 3, 5, 7, 9], target: 7 };
    const run = runOnce(arrays, search, source, input);
    expect(run.status).toBe("completed");
    expect(oracleOk(arrays, input, run)).toBe(false);
  });
});

describe("semantic attacks: sorting", () => {
  it("accepts a correct sort that never emits a swap (selection sort with read/write)", () => {
    // "Skipping needed swaps yet ending sorted" is legitimate learner code: the
    // contract judges stages 1-3, 5 and 6, not the reference's swap pattern.
    const source = [
      "for i from 0 to n-1 do",
      "  let m = i",
      "  for j from i+1 to n-1 do",
      "    if read(j) < read(m) then",
      "      m = j",
      "    end",
      "  end",
      "  let tmp = read(i)",
      "  write(i, read(m))",
      "  write(m, tmp)",
      "end",
    ].join("\n");
    const input: Input = { arr: [5, 1, 4, 2, 8, 3] };
    const run = runOnce(arrays, bubble, source, input);
    expect(run.status).toBe("completed");
    expect(run.events.some((event) => event.type === "swap")).toBe(false);
    expect(oracleOk(arrays, input, run)).toBe(true);
    expect(run.final_state["array"]).toEqual([1, 2, 3, 4, 5, 8]);
  });

  it("rejects a write-only sort that duplicates a value", () => {
    // Ends non-decreasing but is not a permutation of the input.
    const source = ["write(0, read(1))", "write(1, read(1))"].join("\n");
    const input: Input = { arr: [3, 1, 2] };
    const run = runOnce(arrays, bubble, source, input);
    expect(run.status).toBe("completed");
    expect(oracleOk(arrays, input, run)).toBe(false);
  });
});

describe("semantic attacks: traversals", () => {
  it("rejects a DFS operation order labelled as BFS", () => {
    const run = runOnce(graph, bfs, dfs.source, GRAPH_INPUT);
    expect(run.status).toBe("completed");
    const verdict = graph.oracle(GRAPH_INPUT, run);
    expect(verdict.ok).toBe(false);
  });

  it("rejects a BFS operation order labelled as DFS", () => {
    const run = runOnce(graph, dfs, bfs.source, GRAPH_INPUT);
    expect(run.status).toBe("completed");
    const verdict = graph.oracle(GRAPH_INPUT, run);
    expect(verdict.ok).toBe(false);
  });

  it("rejects a BFS that visits a reachable node twice", () => {
    const source = [
      "enqueue(start)",
      "let v = dequeue()",
      "visit(v)",
      "visit(v)",
    ].join("\n");
    const run = runOnce(graph, bfs, source, GRAPH_INPUT);
    expect(run.status).toBe("completed");
    const verdict = graph.oracle(GRAPH_INPUT, run);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.code).toBe("duplicate_visit");
    }
  });

  it("rejects a BFS that leaves a reachable component unvisited", () => {
    const source = [
      "enqueue(start)",
      "let v = dequeue()",
      "visit(v)",
      "dequeue()",
    ].join("\n");
    const run = runOnce(graph, bfs, source, GRAPH_INPUT);
    expect(run.status).toBe("completed");
    expect(graph.oracle(GRAPH_INPUT, run).ok).toBe(false);
  });
});
