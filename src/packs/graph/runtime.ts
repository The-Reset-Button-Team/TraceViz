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
  start: string;
  queue: string[];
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
    start: parsed.start,
    queue: [],
    stack: [],
    visited: [],
    discovered: [],
  };
}

function payloadNode(event: TraceEvent): string {
  return asString(event.payload.node, "payload.node");
}

function payloadNodeOrNull(event: TraceEvent): string | null {
  return asNodeRef(event.payload.node, "payload.node");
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
    const current = asGraphState(state);
    const node = payloadNode(event);
    return {
      ...state,
      queue: [...current.queue, node],
      discovered: appendUnique(current.discovered, node),
    };
  },
  dequeue(state, event) {
    const current = asGraphState(state);
    const node = payloadNodeOrNull(event);
    if (node === null) {
      return { ...state };
    }
    return { ...state, queue: removeFirst(current.queue, node) };
  },
  visit(state, event) {
    const current = asGraphState(state);
    return {
      ...state,
      visited: appendUnique(current.visited, payloadNode(event)),
    };
  },
  discover(state, event) {
    const current = asGraphState(state);
    const to =
      event.payload.to === undefined
        ? null
        : asNodeRef(event.payload.to, "payload.to");
    if (to === null || event.payload.result === false) {
      return { ...state };
    }
    return { ...state, discovered: appendUnique(current.discovered, to) };
  },
  push(state, event) {
    const current = asGraphState(state);
    const node = payloadNode(event);
    return {
      ...state,
      stack: [...current.stack, node],
      discovered: appendUnique(current.discovered, node),
    };
  },
  pop(state, event) {
    const current = asGraphState(state);
    const node = payloadNodeOrNull(event);
    if (node === null) {
      return { ...state };
    }
    return { ...state, stack: removeLast(current.stack, node) };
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

