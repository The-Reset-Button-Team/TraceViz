/**
 * Small, dependency-free helpers shared by packs.
 *
 * Oracles must stay independent of `src/lang`; these helpers only narrow the
 * plain JSON shapes that events and states use.
 */

import type { OracleResult } from "../vta/types";

export function ok(): OracleResult {
  return { ok: true };
}

export function fail(code: string, message: string): OracleResult {
  return { ok: false, code, message };
}

export function failAt(
  code: string,
  message: string,
  seq: number,
  expected?: unknown,
  actual?: unknown,
): OracleResult {
  const result: OracleResult = { ok: false, code, message, seq };
  if (expected !== undefined) {
    result.expected = expected;
  }
  if (actual !== undefined) {
    result.actual = actual;
  }
  return result;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asRecord(
  value: unknown,
  label: string,
): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value;
}

export function asNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`);
  }
  return value;
}

export function asInteger(value: unknown, label: string): number {
  const number = asNumber(value, label);
  if (!Number.isInteger(number)) {
    throw new Error(`${label} must be an integer`);
  }
  return number;
}

export function asString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string`);
  }
  return value;
}

export function asNumberArray(value: unknown, label: string): number[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array`);
  }
  return value.map((item, index) => asNumber(item, `${label}[${index}]`));
}

export function asBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean`);
  }
  return value;
}

/**
 * Node references are opaque. Events normally carry ids as strings/numbers,
 * but a pack builtin invoked by the interpreter may still receive its runtime
 * `{ __node }` wrapper; accept that shape too.
 */
export function asNodeRef(value: unknown, label: string): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "object" && "__node" in value) {
    const id = (value as { __node?: unknown }).__node;
    if (typeof id === "string") {
      return id;
    }
    if (typeof id === "number" && Number.isFinite(id)) {
      return String(id);
    }
  }
  throw new Error(`${label} must be a node reference or null`);
}

export function valueAt<T>(
  values: readonly T[],
  index: number,
  label: string,
): T {
  const value = values[index];
  if (value === undefined) {
    throw new Error(`${label} index ${String(index)} is out of bounds`);
  }
  return value;
}

export function argument(
  args: readonly unknown[],
  index: number,
  label: string,
): unknown {
  if (index < 0 || index >= args.length) {
    throw new Error(`${label} argument ${String(index)} is missing`);
  }
  return args[index];
}

export function integerArgument(
  args: readonly unknown[],
  index: number,
  label: string,
): number {
  return asInteger(argument(args, index, label), `${label} argument ${String(index)}`);
}

export function nodeArgument(
  args: readonly unknown[],
  index: number,
  label: string,
): string | null {
  return asNodeRef(
    argument(args, index, label),
    `${label} argument ${String(index)}`,
  );
}

export function numberArgument(
  args: readonly unknown[],
  index: number,
  label: string,
): number {
  return asNumber(argument(args, index, label), `${label} argument ${String(index)}`);
}

export function signOf(left: number, right: number): -1 | 0 | 1 {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

export function sameNumbers(
  left: readonly number[],
  right: readonly number[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => value === right[index]);
}

export function sameStrings(
  left: readonly string[],
  right: readonly string[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => value === right[index]);
}

/** Deterministic PRNG so generateInput is reproducible. */
export function makeRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(
  random: () => number,
  min: number,
  max: number,
): number {
  return min + Math.floor(random() * (max - min + 1));
}
