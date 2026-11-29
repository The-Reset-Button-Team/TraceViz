import type { Trace, TraceEvent, TraceState } from "./schema";
import { stableStringify } from "./hash";

function cloneRecord<T>(
  record: Record<string, T> | undefined,
): Record<string, T> | undefined {
  return record === undefined ? undefined : { ...record };
}

export function cloneState(state: TraceState): TraceState {
  const next: TraceState = {};
  if (state.array !== undefined) {
    next.array = [...state.array];
  }
  if (state.target !== undefined) {
    next.target = state.target;
  }
  if (state.vars !== undefined) {
    next.vars = cloneRecord(state.vars);
  }
  if (state.nodes !== undefined) {
    next.nodes = [...state.nodes];
  }
  if (state.edges !== undefined) {
    next.edges = state.edges.map((edge) => ({ ...edge }));
  }
  if (state.visited !== undefined) {
    next.visited = [...state.visited];
  }
  if (state.queues !== undefined) {
    next.queues = Object.fromEntries(
      Object.entries(state.queues).map(([key, value]) => [key, [...value]]),
    );
  }
  if (state.stacks !== undefined) {
    next.stacks = Object.fromEntries(
      Object.entries(state.stacks).map(([key, value]) => [key, [...value]]),
    );
  }
  return next;
}

export function cloneEvent(event: TraceEvent): TraceEvent {
  switch (event.type) {
    case "compare":
      return { ...event, payload: { ...event.payload } };
    case "write":
      return { ...event, payload: { ...event.payload } };
    case "visit_node":
      return { ...event, payload: { ...event.payload } };
    case "enqueue":
      return { ...event, payload: { ...event.payload } };
    case "dequeue":
      return { ...event, payload: { ...event.payload } };
    case "push":
      return { ...event, payload: { ...event.payload } };
    case "pop":
      return { ...event, payload: { ...event.payload } };
    case "set_var":
      return { ...event, payload: { ...event.payload } };
    case "swap":
      return {
        ...event,
        payload: {
          ...event.payload,
          before: [event.payload.before[0], event.payload.before[1]],
          after: [event.payload.after[0], event.payload.after[1]],
        },
      };
  }
}

export function cloneTrace(trace: Trace): Trace {
  return {
    schemaVersion: trace.schemaVersion,
    algorithm: trace.algorithm,
    algorithmVersion: trace.algorithmVersion,
    input: trace.input,
    initialState: cloneState(trace.initialState),
    events: trace.events.map(cloneEvent),
    finalState: cloneState(trace.finalState),
    summary: { ...trace.summary },
  };
}

export function deepEqual(left: unknown, right: unknown): boolean {
  return stableStringify(left) === stableStringify(right);
}
