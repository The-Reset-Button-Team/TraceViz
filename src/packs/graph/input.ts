/**
 * Graph pack input. Edges are directed and listed in adjacency order.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asString,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const GRAPH_NODE_LIMIT = 24;
export const GRAPH_EDGE_LIMIT = 80;

export type GraphInput = {
  nodes: string[];
  edges: [string, string][];
  start: string;
};

function parseNodes(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error("nodes must be an array");
  }
  if (value.length > GRAPH_NODE_LIMIT) {
    throw new Error(
      `nodes must contain at most ${String(GRAPH_NODE_LIMIT)} entries`,
    );
  }
  const nodes = value.map((node, index) =>
    asString(node, `nodes[${index}]`),
  );
  if (new Set(nodes).size !== nodes.length) {
    throw new Error("nodes must be unique");
  }
  return nodes;
}

function parseEdges(value: unknown, nodes: readonly string[]): [string, string][] {
  if (!Array.isArray(value)) {
    throw new Error("edges must be an array");
  }
  if (value.length > GRAPH_EDGE_LIMIT) {
    throw new Error(
      `edges must contain at most ${String(GRAPH_EDGE_LIMIT)} entries`,
    );
  }
  const known = new Set(nodes);
  return value.map((edge, index) => {
    if (!Array.isArray(edge) || edge.length !== 2) {
      throw new Error(`edges[${index}] must be a pair of node ids`);
    }
    const source = asString(edge[0], `edges[${index}][0]`);
    const target = asString(edge[1], `edges[${index}][1]`);
    if (!known.has(source) || !known.has(target)) {
      throw new Error(`edges[${index}] uses an unknown node`);
    }
    return [source, target];
  });
}

export const graphInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const record = asRecord(value, "graph input");
    const nodes = parseNodes(record.nodes);
    const edges = parseEdges(record.edges, nodes);
    const start = asString(record.start, "start");
    if (!nodes.includes(start)) {
      throw new Error("start must be one of the nodes");
    }
    return { nodes, edges, start };
  },
};

export function graphInput(value: Input): GraphInput {
  const record = asRecord(value, "graph input");
  const nodes = parseNodes(record.nodes);
  const edges = parseEdges(record.edges, nodes);
  return { nodes, edges, start: asString(record.start, "start") };
}

export function generateGraphInput(seed: number): Input {
  const random = makeRandom(seed);
  const size = randomInt(random, 3, 8);
  const nodes = Array.from({ length: size }, (_, index) =>
    String.fromCharCode(65 + index),
  );
  const edges: [string, string][] = [];
  const seen = new Set<string>();
  const addEdge = (source: string, target: string): void => {
    if (source === target) {
      return;
    }
    const key = `${source}>${target}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    edges.push([source, target]);
  };
  // A directed chain keeps every node reachable from the start.
  for (let index = 0; index + 1 < nodes.length; index += 1) {
    const source = nodes[index];
    const target = nodes[index + 1];
    if (source !== undefined && target !== undefined) {
      addEdge(source, target);
    }
  }
  const extra = randomInt(random, 0, size * 2);
  for (let count = 0; count < extra; count += 1) {
    const source = nodes[randomInt(random, 0, nodes.length - 1)];
    const target = nodes[randomInt(random, 0, nodes.length - 1)];
    if (source !== undefined && target !== undefined) {
      addEdge(source, target);
    }
  }
  return { nodes, edges, start: nodes[0] ?? "A" };
}
