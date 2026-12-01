/**
 * Shape-agnostic inspection helpers.
 *
 * The spec leaves exact `Input` field names to each pack (`arr`/`array`,
 * `graph`/`nodes`). Tests locate the semantic field instead of hard-coding one
 * spelling, so a pack choosing the other documented spelling is still judged.
 */

export function isNumberArray(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === "number" && Number.isFinite(item))
  );
}

export type ArrayField = { key: string; value: number[] };

const PREFERRED_ARRAY_KEYS = ["arr", "array", "values", "data"] as const;

export function findNumberArrayField(
  record: Record<string, unknown>,
): ArrayField | undefined {
  for (const key of PREFERRED_ARRAY_KEYS) {
    const value = record[key];
    if (isNumberArray(value)) {
      return { key, value };
    }
  }
  for (const [key, value] of Object.entries(record)) {
    if (isNumberArray(value)) {
      return { key, value };
    }
  }
  return undefined;
}

export type ArrayPath = { path: string; value: unknown[] };

/** Every array reachable in a plain JSON value, with a dotted path for messages. */
export function deepArrays(value: unknown): ArrayPath[] {
  const found: ArrayPath[] = [];
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      found.push({ path, value: node });
      node.forEach((item, index) => walk(item, `${path}[${String(index)}]`));
      return;
    }
    if (node !== null && typeof node === "object") {
      for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
        walk(child, path === "" ? key : `${path}.${key}`);
      }
    }
  };
  walk(value, "");
  return found;
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}
