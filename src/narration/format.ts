/**
 * Payload value formatting for narration. Every value comes from the trace;
 * nothing here invents state.
 */

export function formatValue(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "unknown";
  if (typeof value === "string") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "not a finite number";
  }
  if (typeof value === "boolean" || typeof value === "bigint") return String(value);
  if (Array.isArray(value)) return `[${value.map(formatValue).join(", ")}]`;
  if (typeof value === "object") return formatObject(value);
  return String(value);
}

function formatObject(value: object): string {
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const body = keys.map((key) => `${key}: ${formatValue(record[key])}`).join(", ");
  return `{${body}}`;
}

/** First key present in the payload; used where packs may name a field differently. */
export function firstPresent(
  payload: Record<string, unknown>,
  keys: readonly string[],
): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) return payload[key];
  }
  return undefined;
}
