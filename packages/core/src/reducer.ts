import type {
  ContainerValue,
  Trace,
  TraceEvent,
  TraceState,
} from "./schema";
import { cloneState } from "./state";

export class ReplayError extends Error {
  readonly seq: number;

  constructor(message: string, seq: number) {
    super(message);
    this.name = "ReplayError";
    this.seq = seq;
  }
}

function fail(message: string, seq: number): never {
  throw new ReplayError(message, seq);
}

function requireArray(
  state: TraceState,
  context: string,
  seq: number,
): number[] {
  if (state.array === undefined) {
    fail(`${context}: state.array is missing`, seq);
  }
  return state.array;
}

function requireIndex(
  array: readonly number[],
  index: number,
  context: string,
  seq: number,
): void {
  if (index < 0 || index >= array.length) {
    fail(
      `${context}: index ${String(index)} is out of bounds for length ${String(array.length)}`,
      seq,
    );
  }
}

function valueAt(
  array: readonly number[],
  index: number,
  context: string,
  seq: number,
): number {
  requireIndex(array, index, context, seq);
  const value = array[index];
  if (value === undefined) {
    fail(`${context}: missing value at index ${String(index)}`, seq);
  }
  return value;
}

function reduceCompare(
  state: TraceState,
  event: Extract<TraceEvent, { type: "compare" }>,
  context: string,
): void {
  const array = requireArray(state, context, event.seq);
  const { i, j, left, right } = event.payload;
  if (valueAt(array, i, context, event.seq) !== left) {
    fail(
      `${context}: array[${String(i)}] is ${String(array[i])}, expected ${String(left)}`,
      event.seq,
    );
  }
  if (j !== undefined) {
    if (valueAt(array, j, context, event.seq) !== right) {
      fail(
        `${context}: array[${String(j)}] is ${String(array[j])}, expected ${String(right)}`,
        event.seq,
      );
    }
    return;
  }
  if (state.target === undefined || state.target !== right) {
    fail(
      `${context}: target is ${String(state.target)}, expected ${String(right)}`,
      event.seq,
    );
  }
}

function reduceSwap(
  state: TraceState,
  event: Extract<TraceEvent, { type: "swap" }>,
  context: string,
): void {
  const array = requireArray(state, context, event.seq);
  const { i, j, before, after } = event.payload;
  const left = valueAt(array, i, context, event.seq);
  const right = valueAt(array, j, context, event.seq);
  if (left !== before[0] || right !== before[1]) {
    fail(
      `${context}: swap pre-state is [${String(left)}, ${String(right)}], expected [${String(before[0])}, ${String(before[1])}]`,
      event.seq,
    );
  }
  array[i] = right;
  array[j] = left;
  if (array[i] !== after[0] || array[j] !== after[1]) {
    fail(
      `${context}: swap post-state is [${String(array[i])}, ${String(array[j])}], expected [${String(after[0])}, ${String(after[1])}]`,
      event.seq,
    );
  }
}

function reduceWrite(
  state: TraceState,
  event: Extract<TraceEvent, { type: "write" }>,
  context: string,
): void {
  const array = requireArray(state, context, event.seq);
  const { index, oldValue, newValue } = event.payload;
  if (valueAt(array, index, context, event.seq) !== oldValue) {
    fail(
      `${context}: array[${String(index)}] is ${String(array[index])}, expected oldValue ${String(oldValue)}`,
      event.seq,
    );
  }
  array[index] = newValue;
}

function reduceVisitNode(
  state: TraceState,
  event: Extract<TraceEvent, { type: "visit_node" }>,
): void {
  const visited = state.visited ?? [];
  visited.push(event.payload.nodeId);
  state.visited = visited;
}

function reduceEnqueue(
  state: TraceState,
  event: Extract<TraceEvent, { type: "enqueue" }>,
): void {
  const queues = state.queues ?? {};
  const queue = queues[event.payload.queueId] ?? [];
  queue.push(event.payload.value);
  queues[event.payload.queueId] = queue;
  state.queues = queues;
}

function reduceDequeue(
  state: TraceState,
  event: Extract<TraceEvent, { type: "dequeue" }>,
  context: string,
): void {
  const queues = state.queues;
  const queue = queues?.[event.payload.queueId];
  if (queue === undefined || queue.length === 0) {
    fail(
      `${context}: queue ${JSON.stringify(event.payload.queueId)} is empty or missing`,
      event.seq,
    );
  }
  const front = queue.shift();
  if (front === undefined || front !== event.payload.value) {
    fail(
      `${context}: dequeued ${String(front)}, expected ${String(event.payload.value)}`,
      event.seq,
    );
  }
}

function reducePush(
  state: TraceState,
  event: Extract<TraceEvent, { type: "push" }>,
): void {
  const stacks = state.stacks ?? {};
  const stack = stacks[event.payload.stackId] ?? [];
  stack.push(event.payload.value);
  stacks[event.payload.stackId] = stack;
  state.stacks = stacks;
}

function reducePop(
  state: TraceState,
  event: Extract<TraceEvent, { type: "pop" }>,
  context: string,
): void {
  const stacks = state.stacks;
  const stack = stacks?.[event.payload.stackId];
  if (stack === undefined || stack.length === 0) {
    fail(
      `${context}: stack ${JSON.stringify(event.payload.stackId)} is empty or missing`,
      event.seq,
    );
  }
  const top = stack.pop();
  if (top === undefined || top !== event.payload.value) {
    fail(
      `${context}: popped ${String(top)}, expected ${String(event.payload.value)}`,
      event.seq,
    );
  }
}

function reduceSetVar(
  state: TraceState,
  event: Extract<TraceEvent, { type: "set_var" }>,
  context: string,
): void {
  const vars = state.vars ?? {};
  const current = vars[event.payload.name];
  if (current === undefined) {
    if (event.payload.before !== null) {
      fail(
        `${context}: variable ${JSON.stringify(event.payload.name)} is unset, expected before=null`,
        event.seq,
      );
    }
  } else if (current !== event.payload.before) {
    fail(
      `${context}: variable ${JSON.stringify(event.payload.name)} is ${String(current)}, expected ${String(event.payload.before)}`,
      event.seq,
    );
  }
  vars[event.payload.name] = event.payload.after;
  state.vars = vars;
}

export function applyEvent(
  state: TraceState,
  event: TraceEvent,
): TraceState {
  const next = cloneState(state);
  const context = `event seq=${String(event.seq)} (${event.type})`;
  switch (event.type) {
    case "compare":
      reduceCompare(next, event, context);
      break;
    case "swap":
      reduceSwap(next, event, context);
      break;
    case "write":
      reduceWrite(next, event, context);
      break;
    case "visit_node":
      reduceVisitNode(next, event);
      break;
    case "enqueue":
      reduceEnqueue(next, event);
      break;
    case "dequeue":
      reduceDequeue(next, event, context);
      break;
    case "push":
      reducePush(next, event);
      break;
    case "pop":
      reducePop(next, event, context);
      break;
    case "set_var":
      reduceSetVar(next, event, context);
      break;
  }
  return next;
}

export function replayStates(
  trace: Trace,
  upToSeq?: number,
): TraceState[] {
  const frames: TraceState[] = [cloneState(trace.initialState)];
  let state = cloneState(trace.initialState);
  for (let index = 0; index < trace.events.length; index += 1) {
    const event = trace.events[index];
    if (event === undefined) {
      throw new ReplayError(`missing event at index ${String(index)}`, index);
    }
    if (upToSeq !== undefined && index > upToSeq) {
      break;
    }
    if (event.seq !== index) {
      throw new ReplayError(
        `non-contiguous seq at index ${String(index)}: got ${String(event.seq)}`,
        index,
      );
    }
    state = applyEvent(state, event);
    frames.push(state);
  }
  return frames;
}

export function replayTrace(
  trace: Trace,
  upToSeq?: number,
): TraceState {
  const frames = replayStates(trace, upToSeq);
  const last = frames[frames.length - 1];
  if (last === undefined) {
    throw new ReplayError("replay produced no state", 0);
  }
  return last;
}

export function isContainerValue(value: unknown): value is ContainerValue {
  return typeof value === "string" || typeof value === "number";
}
