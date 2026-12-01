/**
 * Builds pack inputs from generated samples so tests do not hard-code a field
 * spelling the spec leaves to the pack.
 */
import type { Pack } from "../../src/packs/types";
import type { Input } from "../../src/vta/types";
import { findNumberArrayField } from "./introspection";
import type { GraphSpec } from "./reference";

export function numberArrayOf(input: Input): number[] | undefined {
  return findNumberArrayField(input)?.value;
}

/** Reuses a generated sample's shape but swaps in the given array values. */
export function makeArrayInput(
  pack: Pack,
  values: readonly number[],
): Input | undefined {
  const base = pack.generateInput(0);
  const field = findNumberArrayField(base);
  if (field === undefined) {
    return undefined;
  }
  const input: Input = { ...base, [field.key]: [...values] };
  if (typeof input["n"] === "number") {
    input["n"] = values.length;
  }
  return input;
}

function toEdgeTuples(
  edges: readonly (readonly [string, string])[],
): [string, string][] {
  return edges.map(([from, to]) => [from, to]);
}

/** Reuses a generated graph sample's shape but swaps in the given graph. */
export function makeGraphInput(
  pack: Pack,
  graph: GraphSpec,
): Input | undefined {
  const base = pack.generateInput(0);
  const nodes = base["nodes"];
  const edges = base["edges"];
  if (Array.isArray(nodes) && Array.isArray(edges)) {
    return {
      ...base,
      nodes: [...graph.nodes],
      edges: toEdgeTuples(graph.edges),
      start: graph.start,
    };
  }
  const nested = base["graph"];
  if (nested !== null && typeof nested === "object") {
    const record = nested as Record<string, unknown>;
    if (Array.isArray(record["nodes"]) && Array.isArray(record["edges"])) {
      return {
        ...base,
        graph: {
          ...record,
          nodes: [...graph.nodes],
          edges: toEdgeTuples(graph.edges),
          start: graph.start,
        },
      };
    }
  }
  return undefined;
}
