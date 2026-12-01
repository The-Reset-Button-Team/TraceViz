/**
 * Stack/queue pack runtime. `container` is the single list-backed structure;
 * push/pop act at the back, enqueue/dequeue act at the front.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import { asNumber, numberArgument, valueAt } from "../util";
import { stackQueueInput } from "./input";

export type StackQueueState = {
  container: number[];
};

function asStackQueueState(state: State): StackQueueState {
  return state as unknown as StackQueueState;
}

export function initStackQueueState(input: Input): State {
  const parsed = stackQueueInput(input);
  // Programs start with an empty container and consume the input values.
  void parsed;
  return { container: [] };
}

function payloadValue(event: TraceEvent): number {
  return asNumber(event.payload.value, "payload.value");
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
      const current = asStackQueueState(state);
      const value =
        current.container.length > 0
          ? valueAt(
              current.container,
              current.container.length - 1,
              "container",
            )
          : null;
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
      const current = asStackQueueState(state);
      const value =
        current.container.length > 0
          ? valueAt(current.container, 0, "container")
          : null;
      return { payload: { value }, returnValue: value };
    },
  },
];

export const stackQueueReducers: Partial<Record<EventType, Reducer>> = {
  push(state, event) {
    const current = asStackQueueState(state);
    return { ...state, container: [...current.container, payloadValue(event)] };
  },
  pop(state) {
    const current = asStackQueueState(state);
    if (current.container.length === 0) {
      return { ...state };
    }
    return {
      ...state,
      container: current.container.slice(0, -1),
    };
  },
  enqueue(state, event) {
    const current = asStackQueueState(state);
    return { ...state, container: [...current.container, payloadValue(event)] };
  },
  dequeue(state) {
    const current = asStackQueueState(state);
    if (current.container.length === 0) {
      return { ...state };
    }
    return {
      ...state,
      container: current.container.slice(1),
    };
  },
};

export function containerOf(state: State): number[] {
  return [...asStackQueueState(state).container];
}
