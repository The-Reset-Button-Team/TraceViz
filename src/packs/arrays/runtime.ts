/**
 * Arrays pack runtime: initial state, read-only builtins, and reducers.
 *
 * Builtins never mutate state. Every state change is driven by an emitted
 * event passing through the matching reducer (replay is truth).
 */

import type {
  BuiltinSpec,
  Reducer,
} from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import {
  asNumber,
  integerArgument,
  signOf,
  valueAt,
} from "../util";
import { arraysInput, type ArraysInput } from "./input";

export type ArraysState = {
  array: number[];
  target: number | null;
  low: number | null;
  high: number | null;
  mid: number | null;
  found: number | null;
  sorted: number[];
};

function asArraysState(state: State): ArraysState {
  return state as unknown as ArraysState;
}

export function initArraysState(input: Input): State {
  const parsed: ArraysInput = arraysInput(input);
  return {
    array: [...parsed.array],
    target: parsed.target ?? null,
    low: parsed.array.length > 0 ? 0 : null,
    high: parsed.array.length > 0 ? parsed.array.length - 1 : null,
    mid: null,
    found: null,
    sorted: [],
  };
}

function payloadNumber(event: TraceEvent, key: string): number {
  return asNumber(event.payload[key], `payload.${key}`);
}

export const arraysBuiltins: readonly BuiltinSpec[] = [
  {
    name: "compare",
    arity: 2,
    eventType: "compare",
    compute(state, args) {
      const current = asArraysState(state);
      const i = integerArgument(args, 0, "compare");
      const j = integerArgument(args, 1, "compare");
      const left = valueAt(current.array, i, "array");
      const right = valueAt(current.array, j, "array");
      const result = signOf(left, right);
      return { payload: { i, j, left, right, result }, returnValue: result };
    },
  },
  {
    name: "swap",
    arity: 2,
    eventType: "swap",
    compute(state, args) {
      const current = asArraysState(state);
      const i = integerArgument(args, 0, "swap");
      const j = integerArgument(args, 1, "swap");
      const left = valueAt(current.array, i, "array");
      const right = valueAt(current.array, j, "array");
      return {
        payload: { i, j, before: [left, right], after: [right, left] },
        returnValue: null,
      };
    },
  },
  {
    name: "read",
    arity: 1,
    eventType: "read",
    compute(state, args) {
      const current = asArraysState(state);
      const index = integerArgument(args, 0, "read");
      const value = valueAt(current.array, index, "array");
      return { payload: { index, value }, returnValue: value };
    },
  },
  {
    name: "write",
    arity: 2,
    eventType: "write",
    compute(state, args) {
      const current = asArraysState(state);
      const index = integerArgument(args, 0, "write");
      const newValue = integerArgument(args, 1, "write");
      const oldValue = valueAt(current.array, index, "array");
      return {
        payload: { index, old_value: oldValue, new_value: newValue },
        returnValue: null,
      };
    },
  },
  {
    name: "mark_sorted",
    arity: 1,
    eventType: "mark_sorted",
    compute(_state, args) {
      const index = integerArgument(args, 0, "mark_sorted");
      return { payload: { index }, returnValue: null };
    },
  },
  {
    name: "set_range",
    arity: 2,
    eventType: "set_range",
    compute(_state, args) {
      const low = integerArgument(args, 0, "set_range");
      const high = integerArgument(args, 1, "set_range");
      return { payload: { low, high }, returnValue: null };
    },
  },
  {
    name: "probe",
    arity: 1,
    eventType: "probe",
    compute(state, args) {
      const current = asArraysState(state);
      const mid = integerArgument(args, 0, "probe");
      if (current.target === null) {
        throw new Error("probe requires a target");
      }
      const value = valueAt(current.array, mid, "array");
      const result = signOf(value, current.target);
      return {
        payload: { mid, value, target: current.target, result },
        returnValue: result,
      };
    },
  },
  {
    name: "found",
    arity: 1,
    eventType: "found",
    compute(_state, args) {
      const index = integerArgument(args, 0, "found");
      return { payload: { index }, returnValue: index };
    },
  },
  {
    name: "not_found",
    arity: 0,
    eventType: "not_found",
    compute() {
      return { payload: {}, returnValue: null };
    },
  },
];

function copy(state: State): State {
  return { ...state };
}

export const arraysReducers: Partial<Record<EventType, Reducer>> = {
  compare(state) {
    return copy(state);
  },
  read(state) {
    return copy(state);
  },
  swap(state, event) {
    const current = asArraysState(state);
    const i = payloadNumber(event, "i");
    const j = payloadNumber(event, "j");
    const next = [...current.array];
    const left = valueAt(next, i, "array");
    const right = valueAt(next, j, "array");
    next[i] = right;
    next[j] = left;
    return { ...state, array: next };
  },
  write(state, event) {
    const current = asArraysState(state);
    const index = payloadNumber(event, "index");
    const newValue = asNumber(event.payload.new_value, "payload.new_value");
    const next = [...current.array];
    valueAt(next, index, "array");
    next[index] = newValue;
    return { ...state, array: next };
  },
  mark_sorted(state, event) {
    const current = asArraysState(state);
    const index = payloadNumber(event, "index");
    if (current.sorted.includes(index)) {
      return copy(state);
    }
    return { ...state, sorted: [...current.sorted, index] };
  },
  set_range(state, event) {
    return {
      ...state,
      low: payloadNumber(event, "low"),
      high: payloadNumber(event, "high"),
    };
  },
  probe(state, event) {
    return { ...state, mid: payloadNumber(event, "mid") };
  },
  found(state, event) {
    return { ...state, found: payloadNumber(event, "index") };
  },
  not_found(state) {
    return { ...state, found: null };
  },
};

