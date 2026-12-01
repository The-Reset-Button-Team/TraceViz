/**
 * Linked-list pack input. Programs read `target_index` and `target_value`
 * from this input and operate on the pre-built list (see HANDOFF.md).
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asInteger,
  asNumber,
  asNumberArray,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const LIST_LIMIT = 32;

export type LinkedListInput = {
  values: number[];
  value?: number;
  index?: number;
};

export const linkedListInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const record = asRecord(value, "linked_list input");
    const values = asNumberArray(record.values, "values");
    if (values.length > LIST_LIMIT) {
      throw new Error(`values must contain at most ${String(LIST_LIMIT)} nodes`);
    }
    const parsed: LinkedListInput = { values };
    if (record.value !== undefined) {
      parsed.value = asNumber(record.value, "value");
    }
    if (record.index !== undefined) {
      const index = asInteger(record.index, "index");
      if (index < 0 || index > values.length) {
        throw new Error("index must be between zero and the list length");
      }
      parsed.index = index;
    }
    return parsed;
  },
};

export function linkedListInput(value: Input): LinkedListInput {
  const record = asRecord(value, "linked_list input");
  const values = asNumberArray(record.values, "values");
  const parsed: LinkedListInput = { values };
  if (record.value !== undefined) {
    parsed.value = asNumber(record.value, "value");
  }
  if (record.index !== undefined) {
    parsed.index = asInteger(record.index, "index");
  }
  return parsed;
}

export function generateLinkedListInput(seed: number): Input {
  const random = makeRandom(seed);
  const size = randomInt(random, 1, 8);
  const values = Array.from({ length: size }, () => randomInt(random, -9, 20));
  return {
    values,
    value: randomInt(random, -9, 20),
    index: randomInt(random, 0, size),
  };
}
