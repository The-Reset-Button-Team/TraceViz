/**
 * B+ tree input. Keys are non-negative integers; `target` and `insert` are
 * optional so one pack can ship a search program and an insert program.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asInteger,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const BTREE_KEY_LIMIT = 12;
export const BTREE_VALUE_LIMIT = 99;

export type BTreeInput = {
  keys: number[];
  target?: number;
  insert?: number;
};

function parseOptional(value: unknown, label: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  return asInteger(value, label);
}

export function btreeInput(value: Input): BTreeInput {
  const record = asRecord(value, "btree input");
  const raw = record["keys"];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("keys must be a non-empty array");
  }
  if (raw.length > BTREE_KEY_LIMIT) {
    throw new Error(
      `keys must contain at most ${String(BTREE_KEY_LIMIT)} entries`,
    );
  }
  const keys = raw.map((entry, index) =>
    asInteger(entry, `keys[${index}]`),
  );
  if (new Set(keys).size !== keys.length) {
    throw new Error("keys must be unique");
  }
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index] as number;
    if (key < 0 || key > BTREE_VALUE_LIMIT) {
      throw new Error(
        `keys[${index}] must be between 0 and ${String(BTREE_VALUE_LIMIT)}`,
      );
    }
  }
  const target = parseOptional(record["target"], "target");
  const insert = parseOptional(record["insert"], "insert");
  return {
    keys,
    ...(target === undefined ? {} : { target }),
    ...(insert === undefined ? {} : { insert }),
  };
}

export const btreeInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const parsed = btreeInput(asRecord(value, "btree input"));
    return {
      keys: [...parsed.keys],
      ...(parsed.target === undefined ? {} : { target: parsed.target }),
      ...(parsed.insert === undefined ? {} : { insert: parsed.insert }),
    };
  },
};

export function generateBTreeInput(seed: number): Input {
  const random = makeRandom(seed * 97 + 23);
  const count = randomInt(random, 5, 10);
  const keys: number[] = [];
  while (keys.length < count) {
    const key = randomInt(random, 1, 40);
    if (!keys.includes(key)) {
      keys.push(key);
    }
  }
  const target =
    random() < 0.5
      ? keys[randomInt(random, 0, keys.length - 1)] ?? 1
      : randomInt(random, 0, 60);
  let insert = randomInt(random, 1, 60);
  while (keys.includes(insert)) {
    insert = randomInt(random, 1, 60);
  }
  return { keys, target, insert };
}
