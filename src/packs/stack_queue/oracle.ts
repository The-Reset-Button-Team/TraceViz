/**
 * Stack/queue oracle. Plain code, independent of `src/lang`.
 *
 * Replays the emitted operations on a plain array model and checks LIFO order
 * for the stack program or FIFO order for the queue program.
 */

import type { OracleResult, Run, TraceEvent } from "../../vta/types";
import {
  asNumber,
  asNumberArray,
  asRecord,
  fail,
  failAt,
  messageOf,
  ok,
  sameNumbers,
} from "../util";
import { stackQueueInput, type StackQueueInput } from "./input";

type Kind = "stack" | "queue";

const KIND_BY_PROGRAM: Readonly<Record<string, Kind>> = {
  stack_push_pop: "stack",
  queue_enqueue_dequeue: "queue",
};

function eventNumber(event: TraceEvent): number {
  return asNumber(event.payload.value, "payload.value");
}

function consumeStack(
  input: StackQueueInput,
  events: readonly TraceEvent[],
): OracleResult {
  const model: number[] = [];
  const pushes: number[] = [];
  const pops: number[] = [];
  for (const event of events) {
    if (event.type === "push") {
      const value = eventNumber(event);
      const expected = input.arr[pushes.length];
      if (value !== expected) {
        return failAt(
          "push_order",
          "pushed value does not follow the input order",
          event.seq,
          expected,
          value,
        );
      }
      pushes.push(value);
      model.push(value);
    } else if (event.type === "pop") {
      const value = eventNumber(event);
      const expected = model.pop();
      if (expected === undefined) {
        return failAt(
          "pop_underflow",
          "pop ran when the stack was empty",
          event.seq,
        );
      }
      if (value !== expected) {
        return failAt(
          "lifo_order",
          "pop returned a value that is not the most recent push",
          event.seq,
          expected,
          value,
        );
      }
      pops.push(value);
    } else if (event.type === "enqueue" || event.type === "dequeue") {
      return failAt(
        "wrong_operation",
        "a stack program used a queue operation",
        event.seq,
      );
    }
  }
  if (pushes.length !== input.arr.length) {
    return fail(
      "push_count",
      "the program did not push every input value",
    );
  }
  if (model.length !== 0) {
    return fail("stack_not_empty", "the stack was not empty at the end");
  }
  const expectedPops = [...input.arr].reverse();
  if (!sameNumbers(pops, expectedPops)) {
    return {
      ok: false,
      code: "lifo_model",
      message: "the stack output does not equal the LIFO model",
      expected: expectedPops,
      actual: pops,
    };
  }
  return ok();
}

function consumeQueue(
  input: StackQueueInput,
  events: readonly TraceEvent[],
): OracleResult {
  const model: number[] = [];
  const enqueues: number[] = [];
  const dequeues: number[] = [];
  for (const event of events) {
    if (event.type === "enqueue") {
      const value = eventNumber(event);
      const expected = input.arr[enqueues.length];
      if (value !== expected) {
        return failAt(
          "enqueue_order",
          "enqueued value does not follow the input order",
          event.seq,
          expected,
          value,
        );
      }
      enqueues.push(value);
      model.push(value);
    } else if (event.type === "dequeue") {
      const value = eventNumber(event);
      const expected = model.shift();
      if (expected === undefined) {
        return failAt(
          "dequeue_underflow",
          "dequeue ran when the queue was empty",
          event.seq,
        );
      }
      if (value !== expected) {
        return failAt(
          "fifo_order",
          "dequeue returned a value that is not the oldest enqueue",
          event.seq,
          expected,
          value,
        );
      }
      dequeues.push(value);
    } else if (event.type === "push" || event.type === "pop") {
      return failAt(
        "wrong_operation",
        "a queue program used a stack operation",
        event.seq,
      );
    }
  }
  if (enqueues.length !== input.arr.length) {
    return fail(
      "enqueue_count",
      "the program did not enqueue every input value",
    );
  }
  if (model.length !== 0) {
    return fail("queue_not_empty", "the queue was not empty at the end");
  }
  if (!sameNumbers(dequeues, input.arr)) {
    return {
      ok: false,
      code: "fifo_model",
      message: "the queue output does not equal the FIFO model",
      expected: input.arr,
      actual: dequeues,
    };
  }
  return ok();
}

export function stackQueueOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = stackQueueInput(asRecord(input, "stack_queue input"));
    const kind = KIND_BY_PROGRAM[run.algo];
    if (kind === undefined) {
      return fail(
        "unknown_program",
        `the stack/queue oracle does not know program ${run.algo}`,
      );
    }
    const result =
      kind === "stack"
        ? consumeStack(parsed, run.events)
        : consumeQueue(parsed, run.events);
    if (!result.ok) {
      return result;
    }
    const field = kind === "stack" ? "stack" : "queue";
    const finalContainer = run.final_state[field];
    if (!Array.isArray(finalContainer)) {
      return fail(
        "missing_state",
        `final_state.${field} must be an array`,
      );
    }
    if (asNumberArray(finalContainer, `final_state.${field}`).length !== 0) {
      return fail(
        "state_divergence",
        `the final ${field} is not empty`,
      );
    }
    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}
