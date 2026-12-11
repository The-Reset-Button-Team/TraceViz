/**
 * Reference oracles. Plain, independent implementations used to judge any run,
 * including learner-edited programs. This module must not import src/lang.
 *
 * Input shapes follow the reference inputs in the v1.2 contract:
 *   sorting:        { array: number[] }
 *   binary search:  { array: number[]; target: number }
 *   graph:          { nodes: string[]; edges: [string, string][]; start: string }
 * Graph edges are directed (source -> target), matching the reference BFS.
 */

import type { OracleResult } from "./types";

export type NodeId = string;
export type GraphEdge = readonly [NodeId, NodeId];

export type GraphInput = {
  nodes: readonly NodeId[];
  edges: readonly GraphEdge[];
  start: NodeId;
};

/**
 * True iff `result` is a non-decreasing permutation (same multiset) of
 * `original`. Duplicates are handled by multiset counting.
 */
export function isSortedPermutation(
  original: readonly number[],
  result: readonly number[],
): boolean {
  if (original.length !== result.length) {
    return false;
  }

  const counts = new Map<number, number>();
  for (const value of original) {
    if (!Number.isFinite(value)) {
      return false;
    }
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  for (let index = 0; index < result.length; index += 1) {
    const value = result[index];
    if (value === undefined || !Number.isFinite(value)) {
      return false;
    }
    if (index > 0) {
      const previous = result[index - 1];
      if (previous === undefined || previous > value) {
        return false;
      }
    }
    const remaining = counts.get(value);
    if (remaining === undefined || remaining === 0) {
      return false;
    }
    counts.set(value, remaining - 1);
  }

  for (const remaining of counts.values()) {
    if (remaining !== 0) {
      return false;
    }
  }
  return true;
}

/**
 * Binary search over a non-decreasing array. Returns an index of `target`, or
 * -1 when the target is absent. The input array is the caller's precondition.
 */
export function binarySearchOracle(
  array: readonly number[],
  target: number,
): number {
  let low = 0;
  let high = array.length - 1;
  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    const value = array[mid];
    if (value === undefined) {
      return -1;
    }
    if (value === target) {
      return mid;
    }
    if (value < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return -1;
}

function validateGraph(graph: GraphInput): void {
  const seen = new Set<NodeId>();
  for (const node of graph.nodes) {
    if (typeof node !== "string" || node.length === 0) {
      throw new Error("graph.nodes must contain non-empty strings");
    }
    if (seen.has(node)) {
      throw new Error(`graph.nodes contains duplicate node ${node}`);
    }
    seen.add(node);
  }
  if (!seen.has(graph.start)) {
    throw new Error(`graph.start ${graph.start} is not in graph.nodes`);
  }
  for (const edge of graph.edges) {
    if (!Array.isArray(edge) || edge.length !== 2) {
      throw new Error("graph.edges must contain [from, to] pairs");
    }
    const from = edge[0] as unknown;
    const to = edge[1] as unknown;
    if (typeof from !== "string" || !seen.has(from)) {
      throw new Error(`graph edge source ${String(from)} is not in graph.nodes`);
    }
    if (typeof to !== "string" || !seen.has(to)) {
      throw new Error(`graph edge target ${String(to)} is not in graph.nodes`);
    }
  }
}

/**
 * Breadth-first distances from `start` over directed edges. Reachable nodes
 * (including start at distance 0) are present; unreachable nodes are absent.
 */
export function bfsDistances(
  graph: GraphInput,
  start: NodeId = graph.start,
): Map<NodeId, number> {
  validateGraph(graph);
  if (!graph.nodes.includes(start)) {
    throw new Error(`start ${start} is not in graph.nodes`);
  }

  const adjacency = new Map<NodeId, NodeId[]>();
  for (const node of graph.nodes) {
    adjacency.set(node, []);
  }
  for (const [from, to] of graph.edges) {
    const neighbours = adjacency.get(from);
    if (neighbours !== undefined) {
      neighbours.push(to);
    }
  }

  const distances = new Map<NodeId, number>();
  const queue: NodeId[] = [start];
  distances.set(start, 0);
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head];
    if (node === undefined) {
      continue;
    }
    const distance = distances.get(node);
    if (distance === undefined) {
      continue;
    }
    for (const neighbour of adjacency.get(node) ?? []) {
      if (!distances.has(neighbour)) {
        distances.set(neighbour, distance + 1);
        queue.push(neighbour);
      }
    }
  }
  return distances;
}

/** Oracle result for a sorting run. */
export function checkSortedPermutation(
  original: readonly number[],
  result: readonly number[],
): OracleResult {
  if (isSortedPermutation(original, result)) {
    return { ok: true };
  }
  return {
    ok: false,
    code: "not_sorted_permutation",
    expected: "a non-decreasing permutation of the input array",
    actual: result,
    message: "the output is not a sorted permutation of the input array",
  };
}

/**
 * Oracle result for a binary-search run. Any index holding the target is
 * accepted. Absence is accepted as -1 or null (the two not-found encodings
 * used by the reference inputs and replay state).
 */
export function checkBinarySearch(
  array: readonly number[],
  target: number,
  reportedIndex: number | null,
): OracleResult {
  const expected = binarySearchOracle(array, target);
  if (expected === -1) {
    if (reportedIndex === -1 || reportedIndex === null) {
      return { ok: true };
    }
    return {
      ok: false,
      code: "search_result",
      expected: -1,
      actual: reportedIndex,
      message: "binary search reported an index but the target is absent",
    };
  }
  const reportedValue =
    reportedIndex !== null &&
    Number.isInteger(reportedIndex) &&
    reportedIndex >= 0 &&
    reportedIndex < array.length
      ? array[reportedIndex]
      : undefined;
  if (reportedValue === target) {
    return { ok: true };
  }
  return {
    ok: false,
    code: "search_result",
    expected: expected,
    actual: reportedIndex,
    message: "binary search reported an index that does not hold the target",
  };
}

export type ReportedDistances =
  | ReadonlyMap<NodeId, number>
  | Readonly<Record<NodeId, number>>;

function reportedDistanceEntries(
  reported: ReportedDistances,
): Iterable<readonly [string, number]> {
  if (reported instanceof Map) {
    return reported.entries();
  }
  return Object.entries(reported as Readonly<Record<string, number>>);
}

/** Oracle result for a BFS run: every distance must match the reference. */
export function checkBfsDistances(
  graph: GraphInput,
  start: NodeId,
  reported: ReportedDistances,
): OracleResult {
  const expected = bfsDistances(graph, start);
  const actual = new Map<NodeId, number>();
  for (const [node, distance] of reportedDistanceEntries(reported)) {
    if (
      typeof node !== "string" ||
      typeof distance !== "number" ||
      !Number.isInteger(distance) ||
      distance < 0
    ) {
      return {
        ok: false,
        code: "invalid_distances",
        actual: { node, distance },
        message: "BFS distances must be non-negative integers",
      };
    }
    actual.set(node, distance);
  }

  for (const [node, distance] of expected) {
    const seen = actual.get(node);
    if (seen === undefined) {
      return {
        ok: false,
        code: "bfs_distance",
        expected: distance,
        actual: null,
        message: `node ${node} has no reported distance (expected ${String(distance)})`,
      };
    }
    if (seen !== distance) {
      return {
        ok: false,
        code: "bfs_distance",
        expected: distance,
        actual: seen,
        message: `node ${node} has distance ${String(seen)}, expected ${String(distance)}`,
      };
    }
  }

  for (const node of actual.keys()) {
    if (!expected.has(node)) {
      return {
        ok: false,
        code: "bfs_distance",
        expected: null,
        actual: actual.get(node),
        message: `node ${node} is not reachable in the reference BFS`,
      };
    }
  }

  return { ok: true };
}
