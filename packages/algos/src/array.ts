export function numberAt(
  array: readonly number[],
  index: number,
): number {
  const value = array[index];
  if (value === undefined) {
    throw new Error(`index ${String(index)} is out of bounds`);
  }
  return value;
}

export function lastAt<T>(values: readonly T[]): T {
  const value = values[values.length - 1];
  if (value === undefined) {
    throw new Error("expected a non-empty array");
  }
  return value;
}
