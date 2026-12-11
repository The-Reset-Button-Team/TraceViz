/**
 * Runtime contract resolution.
 *
 * Parallel lanes may export the same concept under a small number of reasonable
 * names. These helpers resolve the documented contract without weakening any
 * assertion: if none of the accepted names exists the test fails loudly with a
 * precise "contract mismatch" message instead of skipping.
 */

export function pickFunction<T>(namespace: object, names: readonly string[]): T {
  const record = namespace as Record<string, unknown>;
  for (const name of names) {
    const value = record[name];
    if (typeof value === "function") {
      return value as T;
    }
  }
  throw new Error(
    `Contract mismatch: expected one of [${names.join(", ")}] to be exported as a function`,
  );
}

export function pickValue<T>(namespace: object, names: readonly string[]): T {
  const record = namespace as Record<string, unknown>;
  for (const name of names) {
    const value = record[name];
    if (value !== undefined) {
      return value as T;
    }
  }
  throw new Error(
    `Contract mismatch: expected one of [${names.join(", ")}] to be exported`,
  );
}

/** Accepts either a boolean or an `{ ok: boolean }` oracle result. */
export function oracleOk(result: unknown): boolean {
  if (typeof result === "boolean") {
    return result;
  }
  if (result !== null && typeof result === "object" && "ok" in result) {
    return Boolean((result as { ok: unknown }).ok);
  }
  throw new Error(
    `Contract mismatch: oracle result must be boolean or { ok: boolean }, got ${String(result)}`,
  );
}
