import type { ReferenceProgram } from "./types";

/**
 * Reference breadth-first search. `start` is the first node. `neighbors(v)`
 * returns the not-yet-seen neighbours of v, so every node is enqueued once and
 * the pending counter can drain the queue without asking for its length.
 */
export const bfsProgram: ReferenceProgram = {
  id: "bfs",
  title: "Breadth-first search",
  rangeParams: null,
  source: [
    "# BFS: explore nodes in the order they are discovered.",
    "enqueue(start)",
    "let pending = 1",
    "while pending > 0 do",
    "  let v = dequeue()",
    "  pending = pending - 1",
    "  visit(v)",
    "  let nbrs = neighbors(v)",
    "  let i = 0",
    "  while nbrs[i] != null do",
    "    let w = nbrs[i]",
    "    discover(v, w)",
    "    enqueue(w)",
    "    pending = pending + 1",
    "    i = i + 1",
    "  end",
    "end",
  ].join("\n"),
};
