import {
  stableStringify,
  type InvariantCheck,
  type InvariantResult,
  type Trace,
} from "@traceviz/core";
import {
  binarySearchInputSchema,
  graphInputSchema,
  sortingInputSchema,
  stackQueueInputSchema,
  type GraphInput,
  type StackQueueInput,
} from "./inputs";

function pass(name: string): InvariantResult {
  return { name, ok: true };
}

function fail(name: string, detail: string): InvariantResult {
  return { name, ok: false, detail };
}

export const sortedOutput: InvariantCheck = (trace) => {
  const input = sortingInputSchema.safeParse(trace.input);
  if (!input.success) {
    return fail("sorted output", "input does not match the sorting schema");
  }
  const output = trace.finalState.array;
  if (output === undefined) {
    return fail("sorted output", "finalState.array is missing");
  }
  for (let index = 1; index < output.length; index += 1) {
    const previous = output[index - 1];
    const current = output[index];
    if (
      previous === undefined ||
      current === undefined ||
      previous > current
    ) {
      return fail(
        "sorted output",
        `array is not non-decreasing at index ${String(index)}`,
      );
    }
  }
  return pass("sorted output");
};

export const permutationOutput: InvariantCheck = (trace) => {
  const input = sortingInputSchema.safeParse(trace.input);
  if (!input.success) {
    return fail(
      "permutation output",
      "input does not match the sorting schema",
    );
  }
  const output = trace.finalState.array;
  if (output === undefined) {
    return fail("permutation output", "finalState.array is missing");
  }
  const counts = new Map<number, number>();
  for (const value of input.data.array) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  for (const value of output) {
    const count = counts.get(value);
    if (count === undefined || count === 0) {
      return fail(
        "permutation output",
        `unexpected value ${String(value)} in the output`,
      );
    }
    counts.set(value, count - 1);
  }
  for (const [value, count] of counts) {
    if (count !== 0) {
      return fail(
        "permutation output",
        `value ${String(value)} appears ${String(count)} times too many`,
      );
    }
  }
  return pass("permutation output");
};

export const sortingInvariants: readonly InvariantCheck[] = [
  sortedOutput,
  permutationOutput,
];

export const binaryArrayUnchanged: InvariantCheck = (trace) => {
  const input = binarySearchInputSchema.safeParse(trace.input);
  if (!input.success) {
    return fail(
      "binary search array unchanged",
      "input does not match the binary search schema",
    );
  }
  const output = trace.finalState.array;
  if (stableStringify(input.data.array) !== stableStringify(output)) {
    return fail(
      "binary search array unchanged",
      "the array changed during the search",
    );
  }
  return pass("binary search array unchanged");
};

export const binaryResultCorrect: InvariantCheck = (trace) => {
  const input = binarySearchInputSchema.safeParse(trace.input);
  if (!input.success) {
    return fail(
      "binary search result",
      "input does not match the binary search schema",
    );
  }
  const found = trace.finalState.vars?.found;
  if (found === null) {
    if (input.data.array.includes(input.data.target)) {
      return fail(
        "binary search result",
        "target exists but the trace reported not found",
      );
    }
    return pass("binary search result");
  }
  if (typeof found !== "number") {
    return fail("binary search result", "found must be a number or null");
  }
  if (trace.finalState.array?.[found] !== input.data.target) {
    return fail(
      "binary search result",
      `array[${String(found)}] does not equal the target`,
    );
  }
  return pass("binary search result");
};

export const binarySearchInvariants: readonly InvariantCheck[] = [
  binaryArrayUnchanged,
  binaryResultCorrect,
];

type GraphData = {
  input: GraphInput;
  adjacency: Map<string, string[]>;
  reachable: Set<string>;
  distance: Map<string, number>;
};

function parseGraph(trace: Trace): GraphData | undefined {
  const parsed = graphInputSchema.safeParse(trace.input);
  if (!parsed.success) {
    return undefined;
  }
  const input = parsed.data;
  const adjacency = new Map<string, string[]>();
  for (const node of input.nodes) {
    adjacency.set(node, []);
  }
  for (const [source, target] of input.edges) {
    const list = adjacency.get(source);
    if (list === undefined || !adjacency.has(target)) {
      return undefined;
    }
    list.push(target);
  }
  const distance = new Map<string, number>();
  const reachable = new Set<string>();
  const queue: string[] = [];
  if (!adjacency.has(input.start)) {
    return undefined;
  }
  distance.set(input.start, 0);
  reachable.add(input.start);
  queue.push(input.start);
  while (queue.length > 0) {
    const node = queue.shift();
    if (node === undefined) {
      break;
    }
    const currentDistance = distance.get(node) ?? 0;
    for (const neighbor of adjacency.get(node) ?? []) {
      if (!reachable.has(neighbor)) {
        reachable.add(neighbor);
        distance.set(neighbor, currentDistance + 1);
        queue.push(neighbor);
      }
    }
  }
  return { input, adjacency, reachable, distance };
}

function graphVisited(trace: Trace): string[] | undefined {
  return trace.finalState.visited;
}

export function graphInvariants(
  kind: "bfs" | "dfs",
): readonly InvariantCheck[] {
  const unique: InvariantCheck = (trace) => {
    const visited = graphVisited(trace);
    if (visited === undefined) {
      return fail("graph visited list", "finalState.visited is missing");
    }
    if (new Set(visited).size !== visited.length) {
      return fail("graph visited list", "a node was visited more than once");
    }
    return pass("graph visited list");
  };

  const reachable: InvariantCheck = (trace) => {
    const graph = parseGraph(trace);
    if (graph === undefined) {
      return fail("graph reachability", "graph input is invalid");
    }
    const visited = graphVisited(trace);
    if (visited === undefined) {
      return fail("graph reachability", "finalState.visited is missing");
    }
    const visitedSet = new Set(visited);
    for (const node of graph.reachable) {
      if (!visitedSet.has(node)) {
        return fail(
          "graph reachability",
          `reachable node ${node} was not visited`,
        );
      }
    }
    for (const node of visited) {
      if (!graph.reachable.has(node)) {
        return fail(
          "graph reachability",
          `node ${node} was visited but is not reachable`,
        );
      }
    }
    return pass("graph reachability");
  };

  const order: InvariantCheck = (trace) => {
    const graph = parseGraph(trace);
    if (graph === undefined) {
      return fail("graph traversal order", "graph input is invalid");
    }
    const visited = graphVisited(trace);
    if (visited === undefined || visited.length === 0) {
      return fail("graph traversal order", "no nodes were visited");
    }
    const first = visited[0];
    if (first !== graph.input.start) {
      return fail(
        "graph traversal order",
        `first visited node was ${String(first)}, expected ${graph.input.start}`,
      );
    }
    if (kind === "bfs") {
      let previousDistance = -1;
      for (const node of visited) {
        const current = graph.distance.get(node);
        if (current === undefined || current < previousDistance) {
          return fail(
            "graph traversal order",
            "BFS visited nodes out of distance order",
          );
        }
        previousDistance = current;
      }
    }
    const seen = new Set<string>();
    for (const node of visited) {
      if (seen.size > 0) {
        const parents = graph.input.edges.some(
          ([source, target]) =>
            target === node && seen.has(source),
        );
        if (!parents) {
          return fail(
            "graph traversal order",
            `node ${node} was visited before any neighbor`,
          );
        }
      }
      seen.add(node);
    }
    return pass("graph traversal order");
  };

  const emptyContainer: InvariantCheck = (trace) => {
    const container =
      kind === "bfs"
        ? trace.finalState.queues?.q
        : trace.finalState.stacks?.s;
    if (container === undefined || container.length !== 0) {
      return fail(
        "graph container drained",
        `${kind === "bfs" ? "queue" : "stack"} was not empty at the end`,
      );
    }
    return pass("graph container drained");
  };

  return [unique, reachable, order, emptyContainer];
}

export const bfsInvariants = graphInvariants("bfs");
export const dfsInvariants = graphInvariants("dfs");

function simulateContainer(input: StackQueueInput): (string | number)[] {
  const container: (string | number)[] = [];
  for (const operation of input.ops) {
    if (input.kind === "stack") {
      if (operation.op === "push") {
        if (operation.value === undefined) {
          throw new Error("push requires a value");
        }
        container.push(operation.value);
      } else if (operation.op === "pop") {
        const value = container.pop();
        if (value === undefined) {
          throw new Error("pop from an empty stack");
        }
        if (
          operation.value !== undefined &&
          operation.value !== value
        ) {
          throw new Error("pop value does not match the stack top");
        }
      } else {
        throw new Error("queue operation in a stack trace");
      }
    } else if (operation.op === "enqueue") {
      if (operation.value === undefined) {
        throw new Error("enqueue requires a value");
      }
      container.push(operation.value);
    } else if (operation.op === "dequeue") {
      const value = container.shift();
      if (value === undefined) {
        throw new Error("dequeue from an empty queue");
      }
      if (
        operation.value !== undefined &&
        operation.value !== value
      ) {
        throw new Error("dequeue value does not match the queue front");
      }
    } else {
      throw new Error("stack operation in a queue trace");
    }
  }
  return container;
}

export const containerResultMatches: InvariantCheck = (trace) => {
  const input = stackQueueInputSchema.safeParse(trace.input);
  if (!input.success) {
    return fail(
      "container result",
      "input does not match the stack/queue schema",
    );
  }
  const expected = simulateContainer(input.data);
  const actual =
    input.data.kind === "stack"
      ? trace.finalState.stacks?.s
      : trace.finalState.queues?.q;
  if (actual === undefined) {
    return fail("container result", "final container is missing");
  }
  if (stableStringify(expected) !== stableStringify(actual)) {
    return fail(
      "container result",
      "final container does not match the operation sequence",
    );
  }
  return pass("container result");
};

export const stackQueueInvariants: readonly InvariantCheck[] = [
  containerResultMatches,
];
