import type { Trace } from "@traceviz/core";
import { buildTrace, type DraftEvent } from "./builder";
import { buildGraphModel } from "./graph";
import { graphInputSchema } from "./inputs";
import { bfsInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "enqueue start; mark start seen",
  "while queue is not empty:",
  "  node = dequeue",
  "  visit node",
  "  for each neighbor not seen: mark seen; enqueue neighbor",
] as const;

function simulate(input: ReturnType<typeof graphInputSchema.parse>): Trace {
  const model = buildGraphModel(input);
  const events: DraftEvent[] = [];
  const queue: string[] = [];
  const seen = new Set<string>([input.start]);

  events.push({
    type: "enqueue",
    line: 1,
    payload: { queueId: "q", value: input.start },
  });
  queue.push(input.start);

  while (queue.length > 0) {
    const node = queue.shift();
    if (node === undefined) {
      throw new Error("queue underflow");
    }
    events.push({
      type: "dequeue",
      line: 3,
      payload: { queueId: "q", value: node },
    });
    events.push({
      type: "visit_node",
      line: 4,
      payload: { nodeId: node },
    });
    for (const neighbor of model.adjacency.get(node) ?? []) {
      if (!seen.has(neighbor)) {
        seen.add(neighbor);
        queue.push(neighbor);
        events.push({
          type: "enqueue",
          line: 5,
          payload: { queueId: "q", value: neighbor },
        });
      }
    }
  }

  return buildTrace({
    algorithm: "bfs",
    algorithmVersion: "1.0.0",
    input,
    initialState: { ...model.baseState, queues: { q: [] } },
    events,
  });
}

export const bfs: AlgorithmModule = {
  id: "bfs",
  title: "Breadth-First Search",
  version: "1.0.0",
  pseudocode,
  generate: (input) => simulate(graphInputSchema.parse(input)),
  invariants: bfsInvariants,
  examples: [
    {
      nodes: ["A", "B", "C"],
      edges: [
        ["A", "B"],
        ["A", "C"],
      ],
      start: "A",
    },
    {
      nodes: ["A", "B", "C", "D"],
      edges: [
        ["A", "B"],
        ["B", "C"],
      ],
      start: "A",
    },
  ],
};
