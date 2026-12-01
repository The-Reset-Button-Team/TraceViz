/**
 * Arrays pack runtime: initial state, read-only builtins, and reducers.
 *
 * `array` is the canonical vta replay field; `arr` mirrors it because the
 * TraceScript interpreter exposes the array under that name. Builtins never
 * mutate state. Reducers assert the payload pre-state and throw on a mismatch,
 * so replay (not postconditions) reports corruption.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import {
  asNumber,
  integerArgument,
  signOf,
  valueAt,
} from "../util";
import { arraysInput, type ArraysInput } from "./input";

export type ArraysState = {
  arr: number[];
  array: number[];
  target: number | null;
  low: number | null;
  high: number | null;
  mid: number | null;
  found: number | null;
  sorted: number[];
  /** Indices the current event is about; empty when it has no operands. */
  active: number[];
};

/**
 * The canonical replay field is `array`; interpreter worlds may only carry the
 * `arr` alias. Reducers accept either starting shape and then write both.
 */
function arrayOf(state: State): number[] {
  const canonical = state["array"];
  if (Array.isArray(canonical)) {
    return canonical as number[];
  }
  const legacy = state["arr"];
  if (Array.isArray(legacy)) {
    return legacy as number[];
  }
  throw new Error("state.array or state.arr must be an array");
}

function withArray(state: State, next: readonly number[]): State {
  return { ...state, array: [...next], arr: [...next] };
}

function sortedOf(state: State): number[] {
  const value = state["sorted"];
  return Array.isArray(value) ? (value as number[]) : [];
}

/**
 * Record the indices an event is about, so the renderer can highlight them.
 *
 * `active` is presentation state derived from the event payload, so it is
 * non-enumerable: `state.active` reads normally in memory, while canonical
 * JSON and `final_state` comparisons are unaffected by a highlight. That
 * keeps core replay paths (which do not run pack reducers) and the
 * interpreter's final state canonically identical.
 */
function withActive(state: State, active: readonly number[]): State {
  const next = { ...state };
  Object.defineProperty(next, "active", {
    value: [...active],
    enumerable: false,
    configurable: true,
    writable: true,
  });
  return next;
}

/** Events with no operand still clear any highlight left by the previous step. */
function clearActive(state: State): State {
  return withActive(state, []);
}

export function initArraysState(input: Input): State {
  const parsed: ArraysInput = arraysInput(input);
  const array = [...parsed.arr];
  return withActive(
    {
      arr: [...array],
      array,
      target: parsed.target ?? null,
      low: array.length > 0 ? 0 : null,
      high: array.length > 0 ? array.length - 1 : null,
      mid: null,
      found: null,
      sorted: [],
    },
    [],
  );
}

function payloadNumber(event: TraceEvent, key: string): number {
  return asNumber(event.payload[key], `payload.${key}`);
}

function payloadPair(event: TraceEvent, key: string): [number, number] {
  const value = event.payload[key];
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`payload.${key} must be a pair`);
  }
  return [
    asNumber(value[0], `payload.${key}[0]`),
    asNumber(value[1], `payload.${key}[1]`),
  ];
}

function mismatch(message: string): never {
  throw new Error(message);
}

export const arraysBuiltins: readonly BuiltinSpec[] = [
  {
    name: "compare",
    arity: 2,
    eventType: "compare",
    compute(state, args) {
      const array = arrayOf(state);
      const i = integerArgument(args, 0, "compare");
      const j = integerArgument(args, 1, "compare");
      const left = valueAt(array, i, "array");
      const right = valueAt(array, j, "array");
      const result = signOf(left, right);
      return { payload: { i, j, left, right, result }, returnValue: result };
    },
  },
  {
    name: "swap",
    arity: 2,
    eventType: "swap",
    compute(state, args) {
      const array = arrayOf(state);
      const i = integerArgument(args, 0, "swap");
      const j = integerArgument(args, 1, "swap");
      const left = valueAt(array, i, "array");
      const right = valueAt(array, j, "array");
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
      const array = arrayOf(state);
      const index = integerArgument(args, 0, "read");
      const value = valueAt(array, index, "array");
      return { payload: { index, value }, returnValue: value };
    },
  },
  {
    name: "write",
    arity: 2,
    eventType: "write",
    compute(state, args) {
      const array = arrayOf(state);
      const index = integerArgument(args, 0, "write");
      const newValue = integerArgument(args, 1, "write");
      const oldValue = valueAt(array, index, "array");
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
      const array = arrayOf(state);
      const target = state["target"];
      if (typeof target !== "number" || !Number.isFinite(target)) {
        throw new Error("probe requires a target");
      }
      const mid = integerArgument(args, 0, "probe");
      const value = valueAt(array, mid, "array");
      const result = signOf(value, target);
      return { payload: { mid, value, target, result }, returnValue: result };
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

export const arraysReducers: Partial<Record<EventType, Reducer>> = {
  compare(state, event) {
    const array = arrayOf(state);
    const i = payloadNumber(event, "i");
    const j = payloadNumber(event, "j");
    const left = payloadNumber(event, "left");
    const right = payloadNumber(event, "right");
    const actualLeft = valueAt(array, i, "array");
    const actualRight = valueAt(array, j, "array");
    if (actualLeft !== left || actualRight !== right) {
      mismatch(
        `compare pre-state mismatch at seq ${String(event.seq)}: state is [${String(actualLeft)}, ${String(actualRight)}], expected [${String(left)}, ${String(right)}]`,
      );
    }
    // The result may be overridden by a decision fork, so only the pre-state
    // operands are asserted here.
    return withActive(state, [i, j]);
  },
  read(state, event) {
    const array = arrayOf(state);
    const index = payloadNumber(event, "index");
    const value = payloadNumber(event, "value");
    if (valueAt(array, index, "array") !== value) {
      mismatch(
        `read pre-state mismatch at seq ${String(event.seq)}: array[${String(index)}] is not ${String(value)}`,
      );
    }
    return withActive(state, [index]);
  },
  swap(state, event) {
    const current = arrayOf(state);
    const i = payloadNumber(event, "i");
    const j = payloadNumber(event, "j");
    const before = payloadPair(event, "before");
    const after = payloadPair(event, "after");
    const actualLeft = valueAt(current, i, "array");
    const actualRight = valueAt(current, j, "array");
    if (actualLeft !== before[0] || actualRight !== before[1]) {
      mismatch(
        `swap pre-state mismatch at seq ${String(event.seq)}: state is [${String(actualLeft)}, ${String(actualRight)}], expected [${String(before[0])}, ${String(before[1])}]`,
      );
    }
    if (after[0] !== before[1] || after[1] !== before[0]) {
      mismatch(
        `swap after-state mismatch at seq ${String(event.seq)}: after is not the reversed before pair`,
      );
    }
    const next = [...current];
    next[i] = after[0];
    next[j] = after[1];
    return withActive(withArray(state, next), [i, j]);
  },
  write(state, event) {
    const current = arrayOf(state);
    const index = payloadNumber(event, "index");
    const oldValue = payloadNumber(event, "old_value");
    const newValue = payloadNumber(event, "new_value");
    if (valueAt(current, index, "array") !== oldValue) {
      mismatch(
        `write pre-state mismatch at seq ${String(event.seq)}: array[${String(index)}] is not ${String(oldValue)}`,
      );
    }
    const next = [...current];
    next[index] = newValue;
    return withActive(withArray(state, next), [index]);
  },
  mark_sorted(state, event) {
    const array = arrayOf(state);
    const sorted = sortedOf(state);
    const index = payloadNumber(event, "index");
    // A forged mark_sorted must not "sort" a position that does not exist
    // (red-team escape E7); reject the index before recording it. The one
    // exception is the shipped reference program's final `mark_sorted(0)` on
    // an empty array (docs/HANDOFF.md), which is kept for compatibility.
    const emptyTerminalMark = array.length === 0 && index === 0;
    if (!emptyTerminalMark) {
      valueAt(array, index, "array");
    }
    if (sorted.includes(index)) {
      return clearActive(state);
    }
    return clearActive({ ...state, sorted: [...sorted, index] });
  },
  set_range(state, event) {
    return withActive(
      {
        ...state,
        low: payloadNumber(event, "low"),
        high: payloadNumber(event, "high"),
      },
      [],
    );
  },
  probe(state, event) {
    const array = arrayOf(state);
    const mid = payloadNumber(event, "mid");
    const value = payloadNumber(event, "value");
    const target = payloadNumber(event, "target");
    if (valueAt(array, mid, "array") !== value) {
      mismatch(
        `probe pre-state mismatch at seq ${String(event.seq)}: array[${String(mid)}] is not ${String(value)}`,
      );
    }
    const stateTarget = state["target"];
    if (typeof stateTarget !== "number" || stateTarget !== target) {
      mismatch(
        `probe target mismatch at seq ${String(event.seq)}: expected ${String(stateTarget)}, got ${String(target)}`,
      );
    }
    return withActive({ ...state, mid }, [mid]);
  },
  found(state, event) {
    return withActive(
      { ...state, found: payloadNumber(event, "index") },
      [],
    );
  },
  not_found(state) {
    return withActive({ ...state, found: null }, []);
  },
  // Run-mechanics events carry no operand. Clearing here keeps the highlight
  // correct for consumers that replay with the pack's reducers; canonical
  // state stays unchanged because `active` is non-enumerable.
  call(state) {
    return clearActive(state);
  },
  return(state) {
    return clearActive(state);
  },
  checkpoint(state) {
    return clearActive(state);
  },
};
