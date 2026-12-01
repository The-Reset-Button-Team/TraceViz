/**
 * Stack/queue reference programs. Each consumes `arr` in order and drains the
 * container, so the same input works for both ADTs.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const stack: ProgramEntry = {
  id: "stack_push_pop",
  title: "Stack (LIFO)",
  aliases: [
    "stack",
    "stacks",
    "lifo",
    "last in first out",
    "push pop",
    "stack push pop",
  ],
  tags: ["stack", "stacks", "lifo", "push", "pop", "container"],
  source: source([
    "for i from 0 to n-1 do",
    "  push(arr[i])",
    "end",
    "for i from 0 to n-1 do",
    "  pop()",
    "end",
  ]),
  notes: {
    1: "Fill the stack from the input.",
    2: "Push the next value {value} onto the stack.",
    5: "Pop the most recent value {value}; last in, first out.",
  },
};

const queue: ProgramEntry = {
  id: "queue_enqueue_dequeue",
  title: "Queue (FIFO)",
  aliases: [
    "queue",
    "queues",
    "fifo",
    "first in first out",
    "enqueue dequeue",
    "queue enqueue dequeue",
  ],
  tags: ["queue", "queues", "fifo", "enqueue", "dequeue", "container"],
  source: source([
    "for i from 0 to n-1 do",
    "  enqueue(arr[i])",
    "end",
    "for i from 0 to n-1 do",
    "  dequeue()",
    "end",
  ]),
  notes: {
    1: "Fill the queue from the input.",
    2: "Place the next value {value} at the back of the queue.",
    5: "Remove the value {value} at the front; first in, first out.",
  },
};

export const stackQueuePrograms: readonly ProgramEntry[] = [stack, queue];
