import type { Trace } from "@traceviz/core";
import { buildTrace, type DraftEvent } from "./builder";
import { buildGraphModel } from "./graph";
import { graphInputSchema } from "./inputs";
import { dfsInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "push start; mark start seen",
  "while stack is not empty:",
  "  node = pop",
  "  visit node",
  "  for each unseen neighbor in reverse order: mark seen; push neighbor",
] as const;

function simulate(input: ReturnType<typeof graphInputSchema.parse>): Trace {
  const model = buildGraphModel(input);
  const events: DraftEvent[] = [];
  const stack: string[] = [];
  const seen = new Set<string>([input.start]);

  events.push({
    type: "push",
    line: 1,
    payload: { stackId: "s", value: input.start },
  });
  stack.push(input.start);

  while (stack.length > 0) {
    const node = stack.pop();
    if (node === undefined) {
      throw new Error("stack underflow");
    }
    events.push({
      type: "pop",
      line: 3,
      payload: { stackId: "s", value: node },
    });
    events.push({
      type: "visit_node",
      line: 4,
      payload: { nodeId: node },
    });
    const neighbors = model.adjacency.get(node) ?? [];
    for (let index = neighbors.length - 1; index >= 0; index -= 1) {
      const neighbor = neighbors[index];
      if (neighbor !== undefined && !seen.has(neighbor)) {
        seen.add(neighbor);
        stack.push(neighbor);
        events.push({
          type: "push",
          line: 5,
          payload: { stackId: "s", value: neighbor },
        });
      }
    }
  }

  return buildTrace({
    algorithm: "dfs",
    algorithmVersion: "1.0.0",
    input,
    initialState: { ...model.baseState, stacks: { s: [] } },
    events,
  });
}

export const dfs: AlgorithmModule = {
  id: "dfs",
  title: "Depth-First Search",
  version: "1.0.0",
  pseudocode,
  generate: (input) => simulate(graphInputSchema.parse(input)),
  invariants: dfsInvariants,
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
