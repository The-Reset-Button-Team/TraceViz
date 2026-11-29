import type {
  Scalar,
  Trace,
  TraceEvent,
  TraceState,
} from "./schema";
import { cloneTrace } from "./state";

export const CORRUPTION_KINDS = [
  "seq_gap",
  "seq_duplicate",
  "unknown_type",
  "payload_missing",
  "payload_extra",
  "payload_type",
  "compare_stale",
  "swap_stale",
  "write_stale",
  "queue_stack_stale",
  "set_var_stale",
  "final_state",
  "summary_count",
  "schema_version",
  "line_invalid",
] as const;

export type CorruptionKind = (typeof CORRUPTION_KINDS)[number];

export type CorruptedTrace = {
  kind: CorruptionKind;
  seed: number;
  /** Event index that was corrupted, or null for trace-level corruption. */
  targetSeq: number | null;
  trace: Trace;
};

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function fakeCompare(seq: number): TraceEvent {
  return {
    seq,
    type: "compare",
    line: 1,
    payload: { i: 0, left: 0.5, right: 1.5 },
  };
}

function fakeSwap(seq: number): TraceEvent {
  return {
    seq,
    type: "swap",
    line: 1,
    payload: { i: 0, j: 0, before: [0.5, 1.5], after: [1.5, 0.5] },
  };
}

function fakeWrite(seq: number): TraceEvent {
  return {
    seq,
    type: "write",
    line: 1,
    payload: { index: 0, oldValue: 0.5, newValue: 1.5 },
  };
}

function fakeDequeue(seq: number): TraceEvent {
  return {
    seq,
    type: "dequeue",
    line: 1,
    payload: { queueId: "corrupt", value: 0.5 },
  };
}

function fakeSetVar(seq: number): TraceEvent {
  return {
    seq,
    type: "set_var",
    line: 1,
    payload: { name: "__corrupt__", before: null, after: true },
  };
}

function ensureEvent(trace: Trace, index: number): TraceEvent {
  const event = trace.events[index];
  if (event !== undefined) {
    return event;
  }
  const created = fakeCompare(trace.events.length);
  trace.events.push(created);
  return created;
}

function findEvent(
  trace: Trace,
  type: TraceEvent["type"],
): TraceEvent | undefined {
  return trace.events.find((event) => event.type === type);
}

function findOrAppend(
  trace: Trace,
  type: TraceEvent["type"],
  create: (seq: number) => TraceEvent,
): TraceEvent {
  const existing = findEvent(trace, type);
  if (existing !== undefined) {
    return existing;
  }
  const created = create(trace.events.length);
  trace.events.push(created);
  return created;
}

function mutateScalar(value: Scalar): Scalar {
  if (value === null) {
    return false;
  }
  if (typeof value === "number") {
    return value + 1;
  }
  if (typeof value === "string") {
    return `${value}_corrupt`;
  }
  return !value;
}

function corruptFinalState(state: TraceState): void {
  if (state.array !== undefined && state.array.length > 0) {
    const first = state.array[0];
    state.array[0] = (first ?? 0) + 1;
    return;
  }
  if (state.target !== undefined) {
    state.target += 1;
    return;
  }
  state.vars = { ...(state.vars ?? {}), __corrupt__: true };
}

export function corruptTrace(
  trace: Trace,
  kind: CorruptionKind,
  seed: number,
): CorruptedTrace {
  const corrupted = cloneTrace(trace);
  const random = mulberry32(seed);
  const pick = (length: number): number =>
    length === 0 ? 0 : Math.floor(random() * length);
  let targetSeq: number | null = null;

  switch (kind) {
    case "seq_gap": {
      const event = ensureEvent(corrupted, pick(corrupted.events.length));
      targetSeq = corrupted.events.indexOf(event);
      event.seq = corrupted.events.length + 7;
      break;
    }
    case "seq_duplicate": {
      ensureEvent(corrupted, 0);
      const first = corrupted.events[0];
      ensureEvent(corrupted, 1);
      const second = corrupted.events[1];
      targetSeq = 1;
      if (first !== undefined && second !== undefined) {
        second.seq = first.seq;
      }
      break;
    }
    case "unknown_type": {
      const event = ensureEvent(corrupted, pick(corrupted.events.length));
      targetSeq = corrupted.events.indexOf(event);
      (event as { type: string }).type = "teleport";
      break;
    }
    case "payload_missing": {
      const event = findOrAppend(corrupted, "compare", fakeCompare);
      targetSeq = corrupted.events.indexOf(event);
      delete (event.payload as Record<string, unknown>).right;
      break;
    }
    case "payload_extra": {
      const event = ensureEvent(corrupted, pick(corrupted.events.length));
      targetSeq = corrupted.events.indexOf(event);
      (event.payload as Record<string, unknown>).corrupt = true;
      break;
    }
    case "payload_type": {
      const event = findOrAppend(corrupted, "compare", fakeCompare);
      targetSeq = corrupted.events.indexOf(event);
      (event.payload as Record<string, unknown>).i = "zero";
      break;
    }
    case "compare_stale": {
      const event = findOrAppend(corrupted, "compare", fakeCompare);
      targetSeq = corrupted.events.indexOf(event);
      if (event.type === "compare") {
        event.payload.left += 1;
      }
      break;
    }
    case "swap_stale": {
      const event = findOrAppend(corrupted, "swap", fakeSwap);
      targetSeq = corrupted.events.indexOf(event);
      if (event.type === "swap") {
        event.payload.before = [
          event.payload.before[0] + 1,
          event.payload.before[1],
        ];
      }
      break;
    }
    case "write_stale": {
      const event = findOrAppend(corrupted, "write", fakeWrite);
      targetSeq = corrupted.events.indexOf(event);
      if (event.type === "write") {
        event.payload.oldValue += 1;
      }
      break;
    }
    case "queue_stack_stale": {
      const dequeued = findEvent(corrupted, "dequeue");
      const popped = findEvent(corrupted, "pop");
      const event =
        dequeued ?? popped ?? findOrAppend(corrupted, "dequeue", fakeDequeue);
      targetSeq = corrupted.events.indexOf(event);
      if (event.type === "dequeue" || event.type === "pop") {
        event.payload.value =
          typeof event.payload.value === "number"
            ? event.payload.value + 1
            : `${event.payload.value}_corrupt`;
      }
      break;
    }
    case "set_var_stale": {
      const event = findOrAppend(corrupted, "set_var", fakeSetVar);
      targetSeq = corrupted.events.indexOf(event);
      if (event.type === "set_var") {
        event.payload.before = mutateScalar(event.payload.before);
      }
      break;
    }
    case "final_state": {
      corruptFinalState(corrupted.finalState);
      break;
    }
    case "summary_count": {
      corrupted.summary.eventCount += 1;
      break;
    }
    case "schema_version": {
      (corrupted as { schemaVersion: string }).schemaVersion = "2.0";
      break;
    }
    case "line_invalid": {
      const event = ensureEvent(corrupted, pick(corrupted.events.length));
      targetSeq = corrupted.events.indexOf(event);
      event.line = 0;
      break;
    }
  }

  return { kind, seed, targetSeq, trace: corrupted };
}
