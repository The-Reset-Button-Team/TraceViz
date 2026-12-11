/**
 * Graph pack runtime. State tracks the queue/stack, visited order, and which
 * nodes have been discovered. Builtins never mutate state.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import { asNodeRef, asString, argument } from "../util";
import { graphInput } from "./input";

export type GraphEdge = { source: string; target: string };

export type GraphState = {
  nodes: string[];
  edges: GraphEdge[];
  /** Interpreter-facing graph data used by the core `neighbors` builtin. */
  graph: { nodes: string[]; edges: [string, string][] };
  start: string;
  /** Canonical replay queue. */
  queue: string[];
  /** Legacy alias read by the interpreter's core `dequeue` builtin. */
  queues: { q: string[] };
  stack: string[];
  visited: string[];
  discovered: string[];
};

function asGraphState(state: State): GraphState {
  return state as unknown as GraphState;
}

export function initGraphState(input: Input): State {
  const parsed = graphInput(input);
  return {
    nodes: [...parsed.nodes],
    edges: parsed.edges.map(([source, target]) => ({ source, target })),
    graph: {
      nodes: [...parsed.nodes],
      edges: parsed.edges.map(([source, target]) => [source, target]),
    },
    start: parsed.start,
    queue: [],
    queues: { q: [] },
    stack: [],
    visited: [],
    discovered: [],
  };
}

function payloadNodeValue(event: TraceEvent): unknown {
  return event.payload.node !== undefined
    ? event.payload.node
    : event.payload.value;
}

function payloadNode(event: TraceEvent): string {
  const node = asNodeRef(payloadNodeValue(event), "payload.node");
  if (node === null) {
    throw new Error("expected a node reference");
  }
  return node;
}

function payloadNodeOrNull(event: TraceEvent): string | null {
  return asNodeRef(payloadNodeValue(event), "payload.node");
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      out.push(item);
    } else if (typeof item === "number" && Number.isFinite(item)) {
      out.push(String(item));
    }
  }
  return out;
}

function discoveredOf(state: State): string[] {
  return stringArray(state["discovered"]);
}

function visitedOf(state: State): string[] {
  return stringArray(state["visited"]);
}

function stackOf(state: State): string[] {
  return stringArray(state["stack"]);
}

function queueOf(state: State): string[] {
  const queue = state["queue"];
  if (Array.isArray(queue)) {
    return stringArray(queue);
  }
  const queues = state["queues"];
  if (typeof queues === "object" && queues !== null) {
    return stringArray((queues as Record<string, unknown>)["q"]);
  }
  return [];
}

function appendUnique(values: readonly string[], value: string): string[] {
  return values.includes(value) ? [...values] : [...values, value];
}

function removeFirst(values: readonly string[], value: string): string[] {
  const index = values.indexOf(value);
  if (index < 0) {
    return [...values];
  }
  return [...values.slice(0, index), ...values.slice(index + 1)];
}

function removeLast(values: readonly string[], value: string): string[] {
  const index = values.lastIndexOf(value);
  if (index < 0) {
    return [...values];
  }
  return [...values.slice(0, index), ...values.slice(index + 1)];
}

function adjacencyTargets(state: State, node: string): string[] {
  const current = asGraphState(state);
  return current.edges
    .filter((edge) => edge.source === node)
    .map((edge) => edge.target);
}

export const graphBuiltins: readonly BuiltinSpec[] = [
  {
    name: "neighbors",
    arity: 1,
    eventType: "discover",
    compute(state, args) {
      const node = asString(argument(args, 0, "neighbors"), "neighbors node");
      return {
        // `to: null` marks a neighbor listing rather than a single edge.
        payload: { from: node, to: null },
        returnValue: adjacencyTargets(state, node),
      };
    },
  },
  {
    name: "enqueue",
    arity: 1,
    eventType: "enqueue",
    compute(_state, args) {
      const node = asString(argument(args, 0, "enqueue"), "enqueue node");
      return { payload: { node }, returnValue: null };
    },
  },
  {
    name: "dequeue",
    arity: 0,
    eventType: "dequeue",
    compute(state) {
      const current = asGraphState(state);
      const node = current.queue[0] ?? null;
      return { payload: { node }, returnValue: node };
    },
  },
  {
    name: "visit",
    arity: 1,
    eventType: "visit",
    compute(_state, args) {
      const node = asString(argument(args, 0, "visit"), "visit node");
      return { payload: { node }, returnValue: null };
    },
  },
  {
    name: "discover",
    arity: 2,
    eventType: "discover",
    compute(state, args) {
      const current = asGraphState(state);
      const from = asString(argument(args, 0, "discover"), "discover from");
      const to = asString(argument(args, 1, "discover"), "discover to");
      const edge = current.edges.some(
        (candidate) =>
          candidate.source === from && candidate.target === to,
      );
      const fresh = edge && !current.discovered.includes(to);
      return {
        payload: { from, to, result: fresh },
        returnValue: fresh,
      };
    },
  },
  {
    name: "push",
    arity: 1,
    eventType: "push",
    compute(_state, args) {
      const node = asString(argument(args, 0, "push"), "push node");
      return { payload: { node }, returnValue: null };
    },
  },
  {
    name: "pop",
    arity: 0,
    eventType: "pop",
    compute(state) {
      const current = asGraphState(state);
      const node =
        current.stack.length > 0
          ? current.stack[current.stack.length - 1] ?? null
          : null;
      return { payload: { node }, returnValue: node };
    },
  },
];

export const graphReducers: Partial<Record<EventType, Reducer>> = {
  enqueue(state, event) {
    const node = payloadNode(event);
    const queue = [...queueOf(state), node];
    return {
      ...state,
      queue,
      queues: { q: [...queue] },
      discovered: appendUnique(discoveredOf(state), node),
    };
  },
  dequeue(state, event) {
    const node = payloadNodeOrNull(event);
    if (node === null) {
      return { ...state };
    }
    const queue = removeFirst(queueOf(state), node);
    return { ...state, queue, queues: { q: [...queue] } };
  },
  visit(state, event) {
    return {
      ...state,
      visited: appendUnique(visitedOf(state), payloadNode(event)),
    };
  },
  discover(state, event) {
    const to =
      event.payload.to === undefined
        ? null
        : asNodeRef(event.payload.to, "payload.to");
    if (to === null || event.payload.result === false) {
      return { ...state };
    }
    return { ...state, discovered: appendUnique(discoveredOf(state), to) };
  },
  push(state, event) {
    const node = payloadNode(event);
    return {
      ...state,
      stack: [...stackOf(state), node],
      discovered: appendUnique(discoveredOf(state), node),
    };
  },
  pop(state, event) {
    const node = payloadNodeOrNull(event);
    if (node === null) {
      return { ...state };
    }
    return { ...state, stack: removeLast(stackOf(state), node) };
  },
};

export function graphAdjacency(state: State): Map<string, string[]> {
  const current = asGraphState(state);
  const adjacency = new Map<string, string[]>();
  for (const node of current.nodes) {
    adjacency.set(node, []);
  }
  for (const edge of current.edges) {
    const list = adjacency.get(edge.source);
    if (list !== undefined) {
      list.push(edge.target);
    }
  }
  return adjacency;
}

