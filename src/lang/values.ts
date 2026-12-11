/**
 * TraceScript value domain.
 *
 * The spec allows integers, booleans, null and opaque node references. We also
 * carry arrays of values so that `neighbors(v)` can return a walkable list
 * without adding strings or objects to the source language. Everything here is
 * plain JSON so interpreter state can be checkpointed and resumed.
 */

import { LangError } from "./errors";

export type NodeRef = { readonly __node: string };

export type Value = number | boolean | null | NodeRef | readonly Value[];

export function nodeRef(id: string | number): NodeRef {
  return { __node: String(id) };
}

export function isNodeRef(value: unknown): value is NodeRef {
  return (
    typeof value === "object" &&
    value !== null &&
    "__node" in value &&
    typeof (value as { __node?: unknown }).__node === "string"
  );
}

export function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function isValueArray(value: Value): value is readonly Value[] {
  return Array.isArray(value);
}

export function valueEquals(a: Value, b: Value): boolean {
  if (isValueArray(a) || isValueArray(b)) {
    if (!isValueArray(a) || !isValueArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i += 1) {
      const left = a[i];
      const right = b[i];
      if (left === undefined || right === undefined) {
        return false;
      }
      if (!valueEquals(left, right)) {
        return false;
      }
    }
    return true;
  }
  if (isNodeRef(a) || isNodeRef(b)) {
    return isNodeRef(a) && isNodeRef(b) && a.__node === b.__node;
  }
  return a === b;
}

/** Convert a value returned by a pack builtin into the runtime domain. */
export function toRuntimeValue(value: unknown, context: string): Value {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new LangError(
        "invalid_value",
        `${context} returned a non-integer number (${String(value)}).`,
      );
    }
    return value;
  }
  if (typeof value === "string") {
    return nodeRef(value);
  }
  if (isNodeRef(value)) {
    return nodeRef(value.__node);
  }
  if (Array.isArray(value)) {
    return value.map((item) => toRuntimeValue(item, context));
  }
  throw new LangError(
    "invalid_value",
    `${context} returned a value outside the TraceScript domain.`,
  );
}

/** Serialize a runtime value for an event payload (node refs become ids). */
export function payloadValue(value: Value): unknown {
  if (isValueArray(value)) {
    return value.map((item) => payloadValue(item));
  }
  if (isNodeRef(value)) {
    return value.__node;
  }
  return value;
}

/** Deep clone that is guaranteed to stay JSON-serializable. */
export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
