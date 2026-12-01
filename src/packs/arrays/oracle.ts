/**
 * Arrays oracle. Plain code, independent of `src/lang`.
 *
 * Sorting programs: replay the emitted events against a plain array, then
 * require the final array to be the stable numeric sort of the input (which
 * also proves the multiset is preserved).
 *
 * Binary search programs: replay the same way, track the reported window, and
 * require the found index (or the empty result) to be truthful.
 */

import type { OracleResult, Run, TraceEvent } from "../../vta/types";
import {
  asInteger,
  asNumber,
  asNumberArray,
  asRecord,
  fail,
  failAt,
  messageOf,
  ok,
  signOf,
  valueAt,
} from "../util";
import { arraysInput, type ArraysInput } from "./input";

type Replay =
  | { ok: true; array: number[] }
  | { ok: false; result: OracleResult };

const SORTING_PROGRAMS = new Set([
  "bubble_sort",
  "insertion_sort",
  "merge_sort",
  "quick_sort",
]);

function readPair(value: unknown, label: string): [number, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`${label} must be a pair`);
  }
  return [
    asNumber(value[0], `${label}[0]`),
    asNumber(value[1], `${label}[1]`),
  ];
}

function checkPairPreState(
  event: TraceEvent,
  array: readonly number[],
  left: number,
  right: number,
): OracleResult | undefined {
  if (
    left < 0 ||
    right < 0 ||
    left >= array.length ||
    right >= array.length
  ) {
    return failAt(
      "compare_bounds",
      "compare referenced a position outside the array",
      event.seq,
      array.length,
      [left, right],
    );
  }
  return undefined;
}

function replayArray(
  input: ArraysInput,
  events: readonly TraceEvent[],
): Replay {
  const array = [...input.array];
  for (const event of events) {
    switch (event.type) {
      case "compare": {
        const i = asInteger(event.payload.i, "payload.i");
        const j = asInteger(event.payload.j, "payload.j");
        const left = asNumber(event.payload.left, "payload.left");
        const right = asNumber(event.payload.right, "payload.right");
        const bounds = checkPairPreState(event, array, i, j);
        if (bounds !== undefined) {
          return { ok: false, result: bounds };
        }
        const actualLeft = valueAt(array, i, "array");
        const actualRight = valueAt(array, j, "array");
        if (actualLeft !== left || actualRight !== right) {
          return {
            ok: false,
            result: failAt(
              "compare_pre_state",
              "compare values do not match the replayed array",
              event.seq,
              [actualLeft, actualRight],
              [left, right],
            ),
          };
        }
        const expectedResult = signOf(left, right);
        if (event.payload.result !== expectedResult) {
          return {
            ok: false,
            result: failAt(
              "compare_result",
              "compare result does not match its values",
              event.seq,
              expectedResult,
              event.payload.result,
            ),
          };
        }
        break;
      }
      case "swap": {
        const i = asInteger(event.payload.i, "payload.i");
        const j = asInteger(event.payload.j, "payload.j");
        const bounds = checkPairPreState(event, array, i, j);
        if (bounds !== undefined) {
          return { ok: false, result: bounds };
        }
        const before = readPair(event.payload.before, "payload.before");
        const after = readPair(event.payload.after, "payload.after");
        const actualLeft = valueAt(array, i, "array");
        const actualRight = valueAt(array, j, "array");
        if (actualLeft !== before[0] || actualRight !== before[1]) {
          return {
            ok: false,
            result: failAt(
              "swap_pre_state",
              "swap before values do not match the replayed array",
              event.seq,
              [actualLeft, actualRight],
              before,
            ),
          };
        }
        if (after[0] !== before[1] || after[1] !== before[0]) {
          return {
            ok: false,
            result: failAt(
              "swap_after_state",
              "swap after values are not the swapped pair",
              event.seq,
              [before[1], before[0]],
              after,
            ),
          };
        }
        array[i] = actualRight;
        array[j] = actualLeft;
        break;
      }
      case "read": {
        const index = asInteger(event.payload.index, "payload.index");
        if (index < 0 || index >= array.length) {
          return {
            ok: false,
            result: failAt(
              "read_bounds",
              "read referenced a position outside the array",
              event.seq,
            ),
          };
        }
        const actual = valueAt(array, index, "array");
        if (event.payload.value !== actual) {
          return {
            ok: false,
            result: failAt(
              "read_pre_state",
              "read value does not match the replayed array",
              event.seq,
              actual,
              event.payload.value,
            ),
          };
        }
        break;
      }
      case "write": {
        const index = asInteger(event.payload.index, "payload.index");
        if (index < 0 || index >= array.length) {
          return {
            ok: false,
            result: failAt(
              "write_bounds",
              "write referenced a position outside the array",
              event.seq,
            ),
          };
        }
        const oldValue = valueAt(array, index, "array");
        if (event.payload.old_value !== oldValue) {
          return {
            ok: false,
            result: failAt(
              "write_pre_state",
              "write old_value does not match the replayed array",
              event.seq,
              oldValue,
              event.payload.old_value,
            ),
          };
        }
        const newValue = asNumber(event.payload.new_value, "payload.new_value");
        array[index] = newValue;
        break;
      }
      case "probe": {
        const mid = asInteger(event.payload.mid, "payload.mid");
        if (mid < 0 || mid >= array.length) {
          return {
            ok: false,
            result: failAt(
              "probe_bounds",
              "probe referenced a position outside the array",
              event.seq,
            ),
          };
        }
        const actual = valueAt(array, mid, "array");
        if (event.payload.value !== actual) {
          return {
            ok: false,
            result: failAt(
              "probe_pre_state",
              "probe value does not match the replayed array",
              event.seq,
              actual,
              event.payload.value,
            ),
          };
        }
        break;
      }
      default:
        break;
    }
  }
  return { ok: true, array };
}

function finalArray(run: Run, replayed: readonly number[]): number[] {
  const raw = run.final_state.array;
  if (!Array.isArray(raw)) {
    return [...replayed];
  }
  return asNumberArray(raw, "final_state.array");
}

function checkSorting(input: ArraysInput, run: Run): OracleResult {
  const replay = replayArray(input, run.events);
  if (!replay.ok) {
    return replay.result;
  }
  const actual = finalArray(run, replay.array);
  if (actual.length !== replay.array.length) {
    return fail(
      "state_divergence",
      "final state length does not match the replayed events",
    );
  }
  if (actual.some((value, index) => value !== replay.array[index])) {
    return fail(
      "state_divergence",
      "final state does not match the replayed events",
    );
  }
  const expected = [...input.array].sort((left, right) => left - right);
  for (let index = 0; index < expected.length; index += 1) {
    const wanted = valueAt(expected, index, "expected");
    const got = actual[index];
    if (got !== wanted) {
      return {
        ok: false,
        code: "not_sorted",
        message: "the output is not the sorted permutation of the input",
        expected: wanted,
        actual: got,
      };
    }
  }
  return ok();
}

function isNonDecreasing(array: readonly number[]): boolean {
  for (let index = 1; index < array.length; index += 1) {
    const previous = array[index - 1];
    const current = array[index];
    if (
      previous === undefined ||
      current === undefined ||
      previous > current
    ) {
      return false;
    }
  }
  return true;
}

function lastFoundIndex(events: readonly TraceEvent[]): number | null | undefined {
  let found: number | null | undefined;
  for (const event of events) {
    if (event.type === "found") {
      found = asInteger(event.payload.index, "payload.index");
    } else if (event.type === "not_found") {
      found = null;
    }
  }
  return found;
}

function checkSearch(input: ArraysInput, run: Run): OracleResult {
  if (!isNonDecreasing(input.array)) {
    return fail(
      "input_not_sorted",
      "binary search requires a non-decreasing input array",
    );
  }
  const replay = replayArray(input, run.events);
  if (!replay.ok) {
    return replay.result;
  }
  if (replay.array.some((value, index) => value !== input.array[index])) {
    return fail("search_mutated_array", "the search changed the array");
  }

  let windowLow = 0;
  let windowHigh = input.array.length - 1;
  for (const event of run.events) {
    if (event.type === "set_range") {
      const low = asInteger(event.payload.low, "payload.low");
      const high = asInteger(event.payload.high, "payload.high");
      if (low > high || low < 0 || high >= input.array.length) {
        return failAt(
          "range_invalid",
          "set_range described an invalid search window",
          event.seq,
          [0, input.array.length - 1],
          [low, high],
        );
      }
      if (low < windowLow || high > windowHigh) {
        return failAt(
          "range_not_monotone",
          "the search window grew instead of shrinking",
          event.seq,
          [windowLow, windowHigh],
          [low, high],
        );
      }
      windowLow = low;
      windowHigh = high;
    } else if (event.type === "probe") {
      const mid = asInteger(event.payload.mid, "payload.mid");
      if (mid < windowLow || mid > windowHigh) {
        return failAt(
          "probe_outside_window",
          "probe used a position outside the current window",
          event.seq,
          [windowLow, windowHigh],
          mid,
        );
      }
      if (event.payload.target !== input.target) {
        return failAt(
          "probe_wrong_target",
          "probe used a different target",
          event.seq,
          input.target,
          event.payload.target,
        );
      }
      const expected = signOf(
        valueAt(input.array, mid, "array"),
        input.target ?? 0,
      );
      if (event.payload.result !== expected) {
        return failAt(
          "probe_result",
          "probe result does not match its value and target",
          event.seq,
          expected,
          event.payload.result,
        );
      }
    }
  }

  const reported = run.final_state.found;
  const found =
    typeof reported === "number"
      ? reported
      : reported === null
        ? null
        : lastFoundIndex(run.events);

  if (found === null || found === undefined) {
    if (input.target !== undefined && input.array.includes(input.target)) {
      return fail(
        "search_missed",
        "the target is in the array but the search said it was absent",
      );
    }
    return ok();
  }
  if (found < 0 || found >= input.array.length) {
    return fail("search_index", "the reported index is outside the array");
  }
  const value = valueAt(input.array, found, "array");
  if (input.target === undefined || value !== input.target) {
    return failAt(
      "search_wrong_index",
      "the reported index does not hold the target",
      found,
      input.target,
      value,
    );
  }
  return ok();
}

export function arraysOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = arraysInput(asRecord(input, "arrays input"));
    if (SORTING_PROGRAMS.has(run.algo)) {
      return checkSorting(parsed, run);
    }
    if (run.algo === "binary_search") {
      return checkSearch(parsed, run);
    }
    return fail(
      "unknown_program",
      `the arrays oracle does not know program ${run.algo}`,
    );
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}
