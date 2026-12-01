/**
 * Stack/queue pack input. One value list drives both reference programs:
 * the stack program pushes then pops, the queue program enqueues then dequeues.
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
  values: number[];
};

export const stackQueueInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const record = asRecord(value, "stack_queue input");
    const values = asNumberArray(record.values, "values");
    if (values.length > CONTAINER_LIMIT) {
      throw new Error(
        `values must contain at most ${String(CONTAINER_LIMIT)} entries`,
      );
    }
    return { values };
  },
};

export function stackQueueInput(value: Input): StackQueueInput {
  const record = asRecord(value, "stack_queue input");
  return { values: asNumberArray(record.values, "values") };
}

export function generateStackQueueInput(seed: number): Input {
  const random = makeRandom(seed);
  const size = randomInt(random, 0, 8);
  return {
    values: Array.from({ length: size }, () => randomInt(random, -9, 20)),
  };
}
