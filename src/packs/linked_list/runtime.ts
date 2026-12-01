/**
 * Linked-list pack runtime.
 *
 * State is a node map plus a head pointer. `initState` builds the list from the
 * input values so reference programs can start at `head()`. `newNode` picks the
 * next opaque id from state without mutating it; the `alloc` reducer commits it.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import {
  asNodeRef,
  asNumber,
  integerArgument,
  nodeArgument,
} from "../util";
import { linkedListInput } from "./input";

export type ListNodeState = {
  value: number;
  next: string | null;
};

export type LinkedListState = {
  nodes: Record<string, ListNodeState>;
  head: string | null;
  nextId: number;
};

function asLinkedListState(state: State): LinkedListState {
  return state as unknown as LinkedListState;
}

export function initLinkedListState(input: Input): State {
  const parsed = linkedListInput(input);
  const nodes: Record<string, ListNodeState> = {};
  parsed.values.forEach((value, index) => {
    nodes[`n${String(index)}`] = { value, next: null };
  });
  for (let index = 0; index < parsed.values.length - 1; index += 1) {
    const node = nodes[`n${String(index)}`];
    if (node !== undefined) {
      node.next = `n${String(index + 1)}`;
    }
  }
  return {
    nodes,
    head: parsed.values.length > 0 ? "n0" : null,
    nextId: parsed.values.length,
  };
}

function nextIdAfter(nodeId: string, current: number): number {
  const match = /^n(\d+)$/.exec(nodeId);
  if (match === null || match[1] === undefined) {
    return current;
  }
  return Math.max(current, Number(match[1]) + 1);
}

function readPayloadNode(event: TraceEvent): string | null {
  return asNodeRef(event.payload.node, "payload.node");
}

function copy(state: State): State {
  return { ...state };
}

export const linkedListBuiltins: readonly BuiltinSpec[] = [
  {
    name: "newNode",
    arity: 1,
    eventType: "alloc",
    compute(state, args) {
      const current = asLinkedListState(state);
      const value = asNumber(
        integerArgument(args, 0, "newNode"),
        "newNode value",
      );
      const node = `n${String(current.nextId)}`;
      return { payload: { node, value }, returnValue: node };
    },
  },
  {
    name: "next",
    arity: 1,
    eventType: "read_next",
    compute(state, args) {
      const current = asLinkedListState(state);
      const node = nodeArgument(args, 0, "next");
      if (node === null) {
        throw new Error("next requires a node");
      }
      const entry = current.nodes[node];
      if (entry === undefined) {
        throw new Error(`unknown node ${node}`);
      }
      return {
        payload: { node, to: entry.next },
        returnValue: entry.next,
      };
    },
  },
  {
    name: "value",
    arity: 1,
    eventType: "read_value",
    compute(state, args) {
      const current = asLinkedListState(state);
      const node = nodeArgument(args, 0, "value");
      if (node === null) {
        throw new Error("value requires a node");
      }
      const entry = current.nodes[node];
      if (entry === undefined) {
        throw new Error(`unknown node ${node}`);
      }
      return {
        payload: { node, value: entry.value },
        returnValue: entry.value,
      };
    },
  },
  {
    name: "setNext",
    arity: 2,
    eventType: "set_next",
    compute(_state, args) {
      const node = nodeArgument(args, 0, "setNext");
      if (node === null) {
        throw new Error("setNext requires a node");
      }
      const to = nodeArgument(args, 1, "setNext");
      return { payload: { node, to }, returnValue: null };
    },
  },
  {
    name: "setHead",
    arity: 1,
    eventType: "set_head",
    compute(_state, args) {
      const node = nodeArgument(args, 0, "setHead");
      return { payload: { node }, returnValue: null };
    },
  },
  {
    name: "head",
    arity: 0,
    // The v1.2 catalogue has no dedicated read-head event. Reading the head is
    // modelled as an idempotent set_head assertion of the current head.
    eventType: "set_head",
    compute(state) {
      const current = asLinkedListState(state);
      return {
        payload: { node: current.head },
        returnValue: current.head,
      };
    },
  },
];

export const linkedListReducers: Partial<Record<EventType, Reducer>> = {
  alloc(state, event) {
    const current = asLinkedListState(state);
    const node = asNodeRef(event.payload.node, "payload.node");
    if (node === null) {
      throw new Error("alloc requires a node");
    }
    const value = asNumber(event.payload.value, "payload.value");
    return {
      ...state,
      nodes: { ...current.nodes, [node]: { value, next: null } },
      nextId: nextIdAfter(node, current.nextId),
    };
  },
  set_next(state, event) {
    const current = asLinkedListState(state);
    const node = readPayloadNode(event);
    if (node === null) {
      throw new Error("set_next requires a node");
    }
    const to = asNodeRef(event.payload.to, "payload.to");
    const entry = current.nodes[node];
    if (entry === undefined) {
      throw new Error(`set_next referenced unknown node ${node}`);
    }
    return {
      ...state,
      nodes: { ...current.nodes, [node]: { value: entry.value, next: to } },
    };
  },
  set_head(state, event) {
    return { ...state, head: readPayloadNode(event) };
  },
  read_next(state) {
    return copy(state);
  },
  read_value(state) {
    return copy(state);
  },
};

