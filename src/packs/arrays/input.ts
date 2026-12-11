/**
 * Arrays pack input.
 *
 * `arr` is the name the TraceScript interpreter binds (and `n` is its length);
 * `array` is accepted as a legacy alias. The generator returns a non-decreasing
 * array with a target so every program on the pack (including binary search)
 * receives a valid input. The learner can still edit the input to any array the
 * schema accepts.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asNumber,
  asNumberArray,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const ARRAY_LIMIT = 32;

export type ArraysInput = {
  arr: number[];
  target?: number;
};

function inputArray(record: Record<string, unknown>): number[] {
  const raw = record.arr !== undefined ? record.arr : record.array;
  const arr = asNumberArray(raw, record.arr !== undefined ? "arr" : "array");
  if (arr.length > ARRAY_LIMIT) {
    throw new Error(`arr must contain at most ${String(ARRAY_LIMIT)} values`);
  }
  return arr;
}

export const arraysInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const record = asRecord(value, "arrays input");
    const arr = inputArray(record);
    if (record.target === undefined) {
      return { arr };
    }
    return { arr, target: asNumber(record.target, "target") };
  },
};

export function arraysInput(value: Input): ArraysInput {
  const record = asRecord(value, "arrays input");
  const arr = inputArray(record);
  if (record.target === undefined) {
    return { arr };
  }
  return { arr, target: asNumber(record.target, "target") };
}

export function generateArraysInput(seed: number): Input {
  const random = makeRandom(seed);
  const size = randomInt(random, 0, 12);
  const arr = Array.from({ length: size }, () =>
    randomInt(random, -9, 20),
  ).sort((left, right) => left - right);
  const target =
    arr.length > 0 && random() < 0.6
      ? arr[randomInt(random, 0, arr.length - 1)] ?? 0
      : randomInt(random, -9, 20);
  return { arr, target };
}
