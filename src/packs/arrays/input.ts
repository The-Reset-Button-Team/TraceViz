/**
 * Arrays pack input.
 *
 * The generator returns a non-decreasing array with a target so that every
 * program on the pack (including binary search) receives a valid input. The
 * learner can still edit the input to any array the schema accepts.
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
  array: number[];
  target?: number;
};

export const arraysInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const record = asRecord(value, "arrays input");
    const array = asNumberArray(record.array, "array");
    if (array.length > ARRAY_LIMIT) {
      throw new Error(`array must contain at most ${String(ARRAY_LIMIT)} values`);
    }
    if (record.target === undefined) {
      return { array };
    }
    return { array, target: asNumber(record.target, "target") };
  },
};

export function arraysInput(value: Input): ArraysInput {
  const record = asRecord(value, "arrays input");
  const array = asNumberArray(record.array, "array");
  if (record.target === undefined) {
    return { array };
  }
  return { array, target: asNumber(record.target, "target") };
}

export function generateArraysInput(seed: number): Input {
  const random = makeRandom(seed);
  const size = randomInt(random, 0, 12);
  const array = Array.from({ length: size }, () =>
    randomInt(random, -9, 20),
  ).sort((left, right) => left - right);
  const target =
    array.length > 0 && random() < 0.6
      ? array[randomInt(random, 0, array.length - 1)] ?? 0
      : randomInt(random, -9, 20);
  return { array, target };
}
