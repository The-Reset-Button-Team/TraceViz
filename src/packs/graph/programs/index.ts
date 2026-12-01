/**
 * Graph reference programs.
 *
 * `for u in neighbors(v)` iterates the adjacency list in edge order. `push`,
 * `enqueue`, and `discover` mark a node as discovered; `pop`/`dequeue` return
 * `null` when the container is empty (see HANDOFF.md).
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const bfs: ProgramEntry = {
  id: "graph_bfs",
  title: "Breadth-First Search",
  aliases: [
    "bfs",
    "breadth first search",
    "breadth-first search",
    "graph bfs",
    "shortest path",
  ],
  tags: ["graph", "graphs", "bfs", "traversal", "queue", "shortest path"],
  source: source([
    "enqueue(start)",
    "let v = dequeue()",
    "while v != null do",
    "  visit(v)",
    "  for u in neighbors(v) do",
    "    if discover(v, u) then",
    "      enqueue(u)",
    "    end",
    "  end",
    "  v = dequeue()",
    "end",
  ]),
  notes: {
    1: "Put the start node {node} in the queue.",
    4: "Visit node {node}.",
    5: "Look at the neighbors of node {from}.",
    6: "Examine the edge from {from} to {to}.",
    7: "Queue node {node} for a later visit.",
    10: "Take the next node {node} from the front of the queue.",
  },
};

const dfs: ProgramEntry = {
  id: "graph_dfs",
  title: "Depth-First Search",
  aliases: [
    "dfs",
    "depth first search",
    "depth-first search",
    "graph dfs",
  ],
  tags: ["graph", "graphs", "dfs", "traversal", "stack"],
  source: source([
    "push(start)",
    "let v = pop()",
    "while v != null do",
    "  visit(v)",
    "  for u in neighbors(v) do",
    "    if discover(v, u) then",
    "      push(u)",
    "    end",
    "  end",
    "  v = pop()",
    "end",
  ]),
  notes: {
    1: "Put the start node {node} on the stack.",
    4: "Visit node {node}.",
    5: "Look at the neighbors of node {from}.",
    6: "Examine the edge from {from} to {to}.",
    7: "Push node {node} for a later visit.",
    10: "Take the next node {node} from the top of the stack.",
  },
};

export const graphPrograms: readonly ProgramEntry[] = [bfs, dfs];
