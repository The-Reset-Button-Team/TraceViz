/**
 * Transaction/concurrency input. Two shared integer variables are enough to
 * show lost updates, lock ordering and serializability without hiding the
 * schedule in a large data structure.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import { asInteger, asRecord, makeRandom, randomInt } from "../util";

export const CONCURRENCY_VALUE_LIMIT = 99;

export type ConcurrencyInput = {
  x: number;
  y: number;
};

export function concurrencyInput(value: Input): ConcurrencyInput {
  const record = asRecord(value, "concurrency input");
  const x = asInteger(record["x"], "x");
  const y = asInteger(record["y"], "y");
  for (const [label, entry] of [
    ["x", x],
    ["y", y],
  ] as const) {
    if (entry < 0 || entry > CONCURRENCY_VALUE_LIMIT) {
      throw new Error(
        `${label} must be between 0 and ${String(CONCURRENCY_VALUE_LIMIT)}`,
      );
    }
  }
  return { x, y };
}

export const concurrencyInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const parsed = concurrencyInput(asRecord(value, "concurrency input"));
    return { x: parsed.x, y: parsed.y };
  },
};

export function generateConcurrencyInput(seed: number): Input {
  const random = makeRandom(seed * 131 + 17);
  return {
    x: randomInt(random, 3, 15),
    y: randomInt(random, 4, 20),
  };
}
