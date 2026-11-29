import type { Trace } from "@traceviz/core";
import { buildTrace, type DraftEvent } from "./builder";
import {
  stackQueueInputSchema,
  type StackQueueInput,
} from "./inputs";
import { stackQueueInvariants } from "./invariants";
import type { AlgorithmModule } from "./types";

const pseudocode = [
  "for each operation:",
  "  stack: push/pop; queue: enqueue/dequeue",
  "apply the operation to the container",
  "return the final container",
] as const;

function simulate(input: StackQueueInput): Trace {
  const events: DraftEvent[] = [];
  const container: (string | number)[] = [];
  const isStack = input.kind === "stack";

  for (const operation of input.ops) {
    if (isStack) {
      if (operation.op === "push") {
        if (operation.value === undefined) {
          throw new Error("push requires a value");
        }
        events.push({
          type: "push",
          line: 2,
          payload: { stackId: "s", value: operation.value },
        });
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
        events.push({
          type: "pop",
          line: 2,
          payload: { stackId: "s", value },
        });
      } else {
        throw new Error(`${operation.op} is not a stack operation`);
      }
    } else if (operation.op === "enqueue") {
      if (operation.value === undefined) {
        throw new Error("enqueue requires a value");
      }
      events.push({
        type: "enqueue",
        line: 2,
        payload: { queueId: "q", value: operation.value },
      });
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
      events.push({
        type: "dequeue",
        line: 2,
        payload: { queueId: "q", value },
      });
    } else {
      throw new Error(`${operation.op} is not a queue operation`);
    }
  }

  return buildTrace({
    algorithm: "stack_queue",
    algorithmVersion: "1.0.0",
    input,
    initialState: isStack
      ? { stacks: { s: [] } }
      : { queues: { q: [] } },
    events,
  });
}

export const stackQueue: AlgorithmModule = {
  id: "stack_queue",
  title: "Stack and Queue Operations",
  version: "1.0.0",
  pseudocode,
  generate: (input) => simulate(stackQueueInputSchema.parse(input)),
  invariants: stackQueueInvariants,
  examples: [
    {
      kind: "stack",
      ops: [
        { op: "push", value: 1 },
        { op: "push", value: 2 },
        { op: "pop" },
      ],
    },
    {
      kind: "queue",
      ops: [
        { op: "enqueue", value: "A" },
        { op: "enqueue", value: "B" },
        { op: "dequeue" },
      ],
    },
  ],
};
