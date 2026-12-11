/**
 * Stack/queue pack input.
 *
 * The reference programs read `arr` and `n`, matching the interpreter's array
 * binding. `values` is accepted as a legacy alias. One value list drives both
 * programs: the stack program pushes then pops, the queue program enqueues then
 * dequeues.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asNumberArray,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const CONTAINER_LIMIT = 32;

export type StackQueueInput = {
  arr: number[];
};

function inputArray(record: Record<string, unknown>): number[] {
  const raw = record.arr !== undefined ? record.arr : record.values;
  const arr = asNumberArray(raw, record.arr !== undefined ? "arr" : "values");
  if (arr.length > CONTAINER_LIMIT) {
    throw new Error(
      `arr must contain at most ${String(CONTAINER_LIMIT)} entries`,
    );
  }
  return arr;
}

export const stackQueueInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const record = asRecord(value, "stack_queue input");
    return { arr: inputArray(record) };
  },
};

export function stackQueueInput(value: Input): StackQueueInput {
  const record = asRecord(value, "stack_queue input");
  return { arr: inputArray(record) };
}

export function generateStackQueueInput(seed: number): Input {
  const random = makeRandom(seed);
  const size = randomInt(random, 0, 8);
  return {
    arr: Array.from({ length: size }, () => randomInt(random, -9, 20)),
  };
}
