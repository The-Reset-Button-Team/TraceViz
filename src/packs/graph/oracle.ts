/**
 * Graph oracle. Plain code, independent of `src/lang`.
 *
 * BFS: queue discipline (dequeue is always the head, each node enqueued once),
 * every reachable node visited, and visit order non-decreasing by the
 * reference distance from the start.
 *
 * DFS: stack discipline (pop is always the top, each node pushed once), every
 * reachable node visited, and no duplicate visits.
 */

import type { OracleResult, Run, TraceEvent } from "../../vta/types";
import {
  asNodeRef,
  asRecord,
  asString,
  fail,
  failAt,
  messageOf,
  ok,
  sameStrings,
} from "../util";
import { graphInput, type GraphInput } from "./input";

type Program = "bfs" | "dfs";

const PROGRAM_BY_ALGO: Readonly<Record<string, Program>> = {
  graph_bfs: "bfs",
  graph_dfs: "dfs",
};

function buildAdjacency(input: GraphInput): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  for (const node of input.nodes) {
    adjacency.set(node, []);
  }
  for (const [source, target] of input.edges) {
    adjacency.get(source)?.push(target);
  }
  return adjacency;
}

type Reference = {
  distance: Map<string, number>;
  reachable: Set<string>;
};

function referenceBfs(input: GraphInput, adjacency: Map<string, string[]>): Reference {
  const distance = new Map<string, number>();
  const reachable = new Set<string>();
  const queue: string[] = [];
  distance.set(input.start, 0);
  reachable.add(input.start);
  queue.push(input.start);
  while (queue.length > 0) {
    const node = queue.shift();
    if (node === undefined) {
      break;
    }
    const current = distance.get(node) ?? 0;
    for (const neighbor of adjacency.get(node) ?? []) {
      if (!reachable.has(neighbor)) {
        reachable.add(neighbor);
        distance.set(neighbor, current + 1);
        queue.push(neighbor);
      }
    }
  }
  return { distance, reachable };
}

function knownNodes(input: GraphInput): Set<string> {
  return new Set(input.nodes);
}

function edgeExists(
  input: GraphInput,
  from: string,
  to: string,
): boolean {
  return input.edges.some(
    ([source, target]) => source === from && target === to,
  );
}

function nodePayloadValue(event: TraceEvent): unknown {
  return event.payload.node !== undefined
    ? event.payload.node
    : event.payload.value;
}

function nodePayload(event: TraceEvent): string {
  const node = asNodeRef(nodePayloadValue(event), "payload.node");
  if (node === null) {
    throw new Error("expected a node reference");
  }
  return node;
}

function nodePayloadOrNull(event: TraceEvent): string | null {
  return asNodeRef(nodePayloadValue(event), "payload.node");
}

function discoverPayload(
  event: TraceEvent,
): { from: string; to: string | null } {
  const from = asString(event.payload.from, "payload.from");
  const to =
    event.payload.to === undefined
      ? null
      : asNodeRef(event.payload.to, "payload.to");
  return { from, to };
}

function checkDiscover(
  input: GraphInput,
  known: Set<string>,
  event: TraceEvent,
): OracleResult | undefined {
  const { from, to } = discoverPayload(event);
  if (!known.has(from)) {
    return failAt(
      "discover_unknown_source",
      "discover named an unknown source node",
      event.seq,
      [...known],
      from,
    );
  }
  if (to === null) {
    return undefined;
  }
  if (!known.has(to)) {
    return failAt(
      "discover_unknown_target",
      "discover named an unknown target node",
      event.seq,
      [...known],
      to,
    );
  }
  if (!edgeExists(input, from, to)) {
    return failAt(
      "discover_missing_edge",
      "discover named an edge that is not in the graph",
      event.seq,
      [from, to],
      [from, to],
    );
  }
  return undefined;
}

function visitedResult(
  input: GraphInput,
  reference: Reference,
  visited: readonly string[],
  program: Program,
): OracleResult | undefined {
  if (visited.length === 0) {
    return fail("no_visits", "the traversal visited no nodes");
  }
  if (visited[0] !== input.start) {
    return failAt(
      "wrong_start",
      "the traversal did not start at the start node",
      0,
      input.start,
      visited[0],
    );
  }
  const visitedSet = new Set(visited);
  if (visitedSet.size !== visited.length) {
    return fail("duplicate_visit", "a node was visited more than once");
  }
  if (visitedSet.size !== reference.reachable.size) {
    return {
      ok: false,
      code: "unreachable_left_out",
      message: "some reachable nodes were not visited",
      expected: [...reference.reachable],
      actual: [...visitedSet],
    };
  }
  for (const node of visitedSet) {
    if (!reference.reachable.has(node)) {
      return failAt(
        "unreachable_visited",
        "the traversal visited a node that is not reachable",
        0,
        [...reference.reachable],
        node,
      );
    }
  }
  if (program === "bfs") {
    let previous = -1;
    for (const node of visited) {
      const distance = reference.distance.get(node);
      if (distance === undefined) {
        return failAt(
          "unreachable_visited",
          "a visited node has no reference distance",
          0,
          [...reference.reachable],
          node,
        );
      }
      if (distance < previous) {
        return fail(
          "bfs_layer_order",
          "BFS visited nodes out of distance order",
        );
      }
      previous = distance;
    }
  }
  return undefined;
}

function replayBfs(
  input: GraphInput,
  events: readonly TraceEvent[],
): OracleResult | undefined {
  const known = knownNodes(input);
  const queue: string[] = [];
  const enqueued = new Set<string>();
  const visited: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case "enqueue": {
        const node = nodePayload(event);
        if (!known.has(node)) {
          return failAt(
            "enqueue_unknown",
            "enqueue named an unknown node",
            event.seq,
            [...known],
            node,
          );
        }
        if (enqueued.has(node)) {
          return failAt(
            "duplicate_enqueue",
            "a node was enqueued more than once",
            event.seq,
            node,
            node,
          );
        }
        enqueued.add(node);
        queue.push(node);
        break;
      }
      case "dequeue": {
        const node = nodePayloadOrNull(event);
        if (node === null) {
          if (queue.length !== 0) {
            return failAt(
              "dequeue_null_nonempty",
              "dequeue returned null while the queue was not empty",
              event.seq,
              queue[0],
              null,
            );
          }
          break;
        }
        const head = queue[0];
        if (head !== node) {
          return failAt(
            "dequeue_order",
            "dequeue did not return the queue head",
            event.seq,
            head,
            node,
          );
        }
        queue.shift();
        break;
      }
      case "visit": {
        const node = nodePayload(event);
        if (visited.includes(node)) {
          return failAt(
            "duplicate_visit",
            "a node was visited more than once",
            event.seq,
            node,
            node,
          );
        }
        visited.push(node);
        break;
      }
      case "discover": {
        const result = checkDiscover(input, known, event);
        if (result !== undefined) {
          return result;
        }
        break;
      }
      case "push":
      case "pop":
        return failAt(
          "wrong_operation",
          "a BFS program used a stack operation",
          event.seq,
        );
      default:
        break;
    }
  }
  if (queue.length !== 0) {
    return fail("queue_not_drained", "the BFS queue was not empty at the end");
  }
  return visitedResult(input, referenceBfs(input, buildAdjacency(input)), visited, "bfs");
}

function replayDfs(
  input: GraphInput,
  events: readonly TraceEvent[],
): OracleResult | undefined {
  const known = knownNodes(input);
  const stack: string[] = [];
  const pushed = new Set<string>();
  const visited: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case "push": {
        const node = nodePayload(event);
        if (!known.has(node)) {
          return failAt(
            "push_unknown",
            "push named an unknown node",
            event.seq,
            [...known],
            node,
          );
        }
        if (pushed.has(node)) {
          return failAt(
            "duplicate_push",
            "a node was pushed more than once",
            event.seq,
            node,
            node,
          );
        }
        pushed.add(node);
        stack.push(node);
        break;
      }
      case "pop": {
        const node = nodePayloadOrNull(event);
        if (node === null) {
          if (stack.length !== 0) {
            return failAt(
              "pop_null_nonempty",
              "pop returned null while the stack was not empty",
              event.seq,
              stack[stack.length - 1],
              null,
            );
          }
          break;
        }
        const top = stack[stack.length - 1];
        if (top !== node) {
          return failAt(
            "pop_order",
            "pop did not return the stack top",
            event.seq,
            top,
            node,
          );
        }
        stack.pop();
        break;
      }
      case "visit": {
        const node = nodePayload(event);
        if (visited.includes(node)) {
          return failAt(
            "duplicate_visit",
            "a node was visited more than once",
            event.seq,
            node,
            node,
          );
        }
        visited.push(node);
        break;
      }
      case "discover": {
        const result = checkDiscover(input, known, event);
        if (result !== undefined) {
          return result;
        }
        break;
      }
      case "enqueue":
      case "dequeue":
        return failAt(
          "wrong_operation",
          "a DFS program used a queue operation",
          event.seq,
        );
      default:
        break;
    }
  }
  if (stack.length !== 0) {
    return fail("stack_not_drained", "the DFS stack was not empty at the end");
  }
  return visitedResult(input, referenceBfs(input, buildAdjacency(input)), visited, "dfs");
}

function finalStateVisited(run: Run): string[] | undefined {
  const raw = run.final_state.visited;
  if (!Array.isArray(raw)) {
    return undefined;
  }
  return raw.map((node, index) => asString(node, `final_state.visited[${index}]`));
}

export function graphOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = graphInput(asRecord(input, "graph input"));
    const program = PROGRAM_BY_ALGO[run.algo];
    if (program === undefined) {
      return fail(
        "unknown_program",
        `the graph oracle does not know program ${run.algo}`,
      );
    }
    const result =
      program === "bfs"
        ? replayBfs(parsed, run.events)
        : replayDfs(parsed, run.events);
    if (result !== undefined) {
      return result;
    }
    const stateVisited = finalStateVisited(run);
    if (stateVisited !== undefined) {
      const replayed = run.events
        .filter((event) => event.type === "visit")
        .map((event) => nodePayload(event));
      if (!sameStrings(stateVisited, replayed)) {
        return fail(
          "state_divergence",
          "final state visits do not match the replayed visit events",
        );
      }
    }
    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}

// Kept for tests and future oracles that need the reference distances.
export { buildAdjacency, referenceBfs };
export type { Reference };
