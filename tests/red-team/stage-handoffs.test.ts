/**
 * Stage-UI handoff probes.
 *
 * These are the integration seams named in docs/HANDOFF.md. The Workbench
 * compensates for several of them locally; the tests below ask whether the
 * public contract APIs are safe on their own.
 */

import { describe, expect, it } from "vitest";
import type { Input } from "../../src/vta/types";
import { runChecks } from "../../src/fork";
import {
  requirePack,
  requireProgram,
  runOnce,
  validateReducersOnly,
  validateWithPack,
} from "./helpers";

const arrays = requirePack("arrays");
const linked = requirePack("linked_list");
const stackQueue = requirePack("stack_queue");
const graph = requirePack("graph");

const bubble = requireProgram(arrays, "bubble_sort");
const merge = requireProgram(arrays, "merge_sort");
const quick = requireProgram(arrays, "quick_sort");
const search = requireProgram(arrays, "binary_search");
const reverse = requireProgram(linked, "linked_list_reverse");
const queue = requireProgram(stackQueue, "queue_enqueue_dequeue");
const bfs = requireProgram(graph, "graph_bfs");
const dfs = requireProgram(graph, "graph_dfs");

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

describe("handoff: call depth 0 vs 1", () => {
  it.fails("validates a recursive reference run with the pack reducer map", () => {
    // ESCAPE: the interpreter emits the first user call at depth 1, while the
    // core reducer expects depth == call_stack.length (0). The Workbench hides
    // this with view-only call/return reducers; the contract API does not.
    const run = runOnce(arrays, merge, merge.source, { arr: [4, 2, 1] });
    expect(run.status).toBe("completed");
    expect(validateReducersOnly(run, arrays).ok).toBe(true);
  });

  it.fails("validates a recursive reference run through the full validator", () => {
    // Same escape, reached through replay -> oracle.
    const run = runOnce(arrays, quick, quick.source, { arr: [4, 2, 1, 3] });
    expect(run.status).toBe("completed");
    expect(validateWithPack(run, arrays).ok).toBe(true);
  });
});

describe("handoff: schema rejects pack-specific payloads", () => {
  it.fails("validates a stack/queue enqueue/dequeue trace", () => {
    // ESCAPE: stack_queue enqueue/dequeue carry {value}; the shared schema
    // requires {node}. The Workbench falls back to a schema-less validation.
    const input: Input = { arr: [3, 1, 4] };
    const run = runOnce(stackQueue, queue, queue.source, input);
    expect(run.status).toBe("completed");
    expect(validateWithPack(run, stackQueue).ok).toBe(true);
  });

  it.fails("validates a graph BFS trace with discover {from,to,result} and to:null", () => {
    // ESCAPE: graph emits `result` (not in the catalogue) and neighbors()
    // emits discover {to: null} (schema requires a node id).
    const run = runOnce(graph, bfs, bfs.source, GRAPH_INPUT);
    expect(run.status).toBe("completed");
    expect(validateWithPack(run, graph).ok).toBe(true);
  });

  it.fails("validates a graph DFS trace that uses push/pop {node}", () => {
    // ESCAPE: the catalogue's push/pop payload is {value}; the graph pack uses
    // {node}.
    const run = runOnce(graph, dfs, dfs.source, GRAPH_INPUT);
    expect(run.status).toBe("completed");
    expect(validateWithPack(run, graph).ok).toBe(true);
  });
});

describe("handoff: runChecks misses pack options", () => {
  it.fails("passes its own reference stack/queue program", () => {
    // ESCAPE: runChecks runs without pack.builtins/reducers, so push/pop are
    // read from a never-updated core stack and pop yields null.
    const result = runChecks(queue.source, stackQueue, {
      algo: queue.id,
      shrink: false,
    });
    expect(result.ok).toBe(true);
  });

  it.fails("passes its own reference graph program", () => {
    // ESCAPE: core discover/discover payloads and missing reducers.
    const result = runChecks(bfs.source, graph, {
      algo: bfs.id,
      shrink: false,
    });
    expect(result.ok).toBe(true);
  });

  it.fails("passes its own reference linked-list program", () => {
    // ESCAPE: without pack.reducers the interpreter world never changes, so
    // the declared final_state diverges from replay.
    const result = runChecks(reverse.source, linked, {
      algo: reverse.id,
      shrink: false,
    });
    expect(result.ok).toBe(true);
  });

  it.fails("passes its own recursive reference programs", () => {
    // ESCAPE: call depth mismatch (merge/quick).
    for (const program of [merge, quick]) {
      const result = runChecks(program.source, arrays, {
        algo: program.id,
        shrink: false,
      });
      expect(result.ok, program.id).toBe(true);
    }
  });

  it.fails("passes its own reference binary search", () => {
    // ESCAPE: the interpreter world does not apply the arrays probe reducer,
    // so final_state.mid diverges from replay.
    const result = runChecks(search.source, arrays, {
      algo: search.id,
      shrink: false,
    });
    expect(result.ok).toBe(true);
  });
});

describe("handoff: generateInput is sorted, sorting checks are not", () => {
  it("arrays.generateInput is non-decreasing (binary-search compatible)", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const input = arrays.generateInput(seed);
      const arr = input["arr"];
      if (!Array.isArray(arr)) {
        throw new Error("arrays.generateInput did not return arr");
      }
      for (let index = 1; index < arr.length; index += 1) {
        expect(arr[index]).toBeGreaterThanOrEqual(arr[index - 1] as number);
      }
    }
  });

  it.fails("rejects a compare-only bubble sort on the check inputs", () => {
    // ESCAPE: runChecks does not shuffle sorted inputs for sorting programs, so
    // a program that never swaps passes 50/50 and is labelled
    // "Passes checks (50 inputs)". The Workbench compensates with checkPackFor.
    const compareOnly = [
      "for end from n-1 down to 1 do",
      "  for i from 0 to end-1 do",
      "    compare(i, i + 1)",
      "  end",
      "end",
    ].join("\n");
    const result = runChecks(compareOnly, arrays, {
      algo: bubble.id,
      shrink: false,
    });
    expect(result.ok).toBe(false);
  });
});
