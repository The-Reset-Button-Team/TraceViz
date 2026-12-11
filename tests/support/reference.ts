/**
 * Plain-JavaScript references. Written from textbook definitions, never from
 * src/lang or the pack oracles, so they can judge them.
 */

export function sortNumbers(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

export function isSorted(values: readonly number[]): boolean {
  for (let index = 1; index < values.length; index += 1) {
    const previous = values[index - 1];
    const current = values[index];
    if (previous === undefined || current === undefined || previous > current) {
      return false;
    }
  }
  return true;
}

export function countValues(values: readonly number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

export function isPermutation(
  a: readonly number[],
  b: readonly number[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const left = countValues(a);
  const right = countValues(b);
  if (left.size !== right.size) {
    return false;
  }
  for (const [value, count] of left) {
    if (right.get(value) !== count) {
      return false;
    }
  }
  return true;
}

export function containsValue(
  values: readonly number[],
  target: number,
): boolean {
  return values.includes(target);
}

/**
 * Lower-bound binary search. Returns an index holding `target`, or -1 when the
 * target is absent. Duplicate values make any holding index acceptable.
 */
export function binarySearchIndex(
  sorted: readonly number[],
  target: number,
): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const value = sorted[mid];
    if (value === undefined) {
      return -1;
    }
    if (value < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  const found = sorted[low];
  return found === target ? low : -1;
}

export type GraphSpec = {
  nodes: readonly string[];
  edges: readonly (readonly [string, string])[];
  start: string;
};

/** Textbook BFS on a directed graph: shortest edge count from `start`. */
export function bfsDistances(
  graph: GraphSpec,
  start: string = graph.start,
): Record<string, number> {
  const adjacency = new Map<string, string[]>();
  for (const node of graph.nodes) {
    adjacency.set(node, []);
  }
  for (const [from, to] of graph.edges) {
    const list = adjacency.get(from);
    if (list !== undefined) {
      list.push(to);
    }
  }
  const distances: Record<string, number> = {};
  if (!adjacency.has(start)) {
    return distances;
  }
  const queue: string[] = [start];
  distances[start] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head];
    if (node === undefined) {
      continue;
    }
    const distance = distances[node] ?? 0;
    for (const neighbour of adjacency.get(node) ?? []) {
      if (!(neighbour in distances)) {
        distances[neighbour] = distance + 1;
        queue.push(neighbour);
      }
    }
  }
  return distances;
}

/** Normalizes a Map or plain object of distances to a plain object. */
export function normalizeDistances(
  value: unknown,
): Record<string, number> {
  if (value instanceof Map) {
    const out: Record<string, number> = {};
    for (const [key, distance] of value) {
      if (typeof distance !== "number") {
        throw new Error(`bfsDistances returned a non-number distance for ${String(key)}`);
      }
      out[String(key)] = distance;
    }
    return out;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, number> = {};
    for (const [key, distance] of Object.entries(value as Record<string, unknown>)) {
      if (typeof distance !== "number") {
        throw new Error(`bfsDistances returned a non-number distance for ${key}`);
      }
      out[key] = distance;
    }
    return out;
  }
  throw new Error(`bfsDistances must return a Map or object, got ${String(value)}`);
}
