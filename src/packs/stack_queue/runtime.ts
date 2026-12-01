/**
 * Stack/queue pack runtime.
 *
 * Replay fields are the canonical `stack` and `queue`. `arr`/`array` mirror the
 * input values because the interpreter binds `arr` and computes `n` from it.
 * push/pop act at the back of `stack`; enqueue/dequeue act at the front of
 * `queue`.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import { asNumber, numberArgument, valueAt } from "../util";
import { stackQueueInput } from "./input";

export type StackQueueState = {
  arr: number[];
  array: number[];
  stack: number[];
  queue: number[];
};

export function initStackQueueState(input: Input): State {
  const parsed = stackQueueInput(input);
  return {
    arr: [...parsed.arr],
    array: [...parsed.arr],
    stack: [],
    queue: [],
  };
}

function payloadValue(event: TraceEvent): number {
  return asNumber(event.payload.value, "payload.value");
}

function numberList(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => asNumber(item, "container value"));
}

function stackOf(state: State): number[] {
  return numberList(state["stack"]);
}

function queueOf(state: State): number[] {
  return numberList(state["queue"]);
}

export const stackQueueBuiltins: readonly BuiltinSpec[] = [
  {
    name: "push",
    arity: 1,
    eventType: "push",
    compute(_state, args) {
      const value = asNumber(numberArgument(args, 0, "push"), "push value");
      return { payload: { value }, returnValue: null };
    },
  },
  {
    name: "pop",
    arity: 0,
    eventType: "pop",
    compute(state) {
      const stack = stackOf(state);
      const value =
        stack.length > 0 ? valueAt(stack, stack.length - 1, "stack") : null;
      return { payload: { value }, returnValue: value };
    },
  },
  {
    name: "enqueue",
    arity: 1,
    eventType: "enqueue",
    compute(_state, args) {
      const value = asNumber(
        numberArgument(args, 0, "enqueue"),
        "enqueue value",
      );
      return { payload: { value }, returnValue: null };
    },
  },
  {
    name: "dequeue",
    arity: 0,
    eventType: "dequeue",
    compute(state) {
      const queue = queueOf(state);
      const value = queue.length > 0 ? valueAt(queue, 0, "queue") : null;
      return { payload: { value }, returnValue: value };
    },
  },
];

export const stackQueueReducers: Partial<Record<EventType, Reducer>> = {
  push(state, event) {
    return { ...state, stack: [...stackOf(state), payloadValue(event)] };
  },
  pop(state) {
    const stack = stackOf(state);
    if (stack.length === 0) {
      return { ...state };
    }
    return { ...state, stack: stack.slice(0, -1) };
  },
  enqueue(state, event) {
    return { ...state, queue: [...queueOf(state), payloadValue(event)] };
  },
  dequeue(state) {
    const queue = queueOf(state);
    if (queue.length === 0) {
      return { ...state };
    }
    return { ...state, queue: queue.slice(1) };
  },
};
