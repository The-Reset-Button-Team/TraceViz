import type { TraceState } from "@traceviz/core";
import type { GraphInput } from "./inputs";

export type GraphModel = {
  input: GraphInput;
  adjacency: Map<string, string[]>;
  baseState: TraceState;
};

export function buildGraphModel(input: GraphInput): GraphModel {
  const adjacency = new Map<string, string[]>();
  for (const node of input.nodes) {
    adjacency.set(node, []);
  }
  if (!adjacency.has(input.start)) {
    throw new Error(`start node ${input.start} is not in the node list`);
  }
  for (const [source, target] of input.edges) {
    const list = adjacency.get(source);
    if (list === undefined) {
      throw new Error(`edge source ${source} is not in the node list`);
    }
    if (!adjacency.has(target)) {
      throw new Error(`edge target ${target} is not in the node list`);
    }
    list.push(target);
  }
  return {
    input,
    adjacency,
    baseState: {
      nodes: [...input.nodes],
      edges: input.edges.map(([source, target], index) => ({
        edgeId: `e${String(index)}`,
        source,
        target,
      })),
      visited: [],
    },
  };
}
