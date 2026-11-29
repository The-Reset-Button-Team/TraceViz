import {
  TRACE_SCHEMA_VERSION,
  applyEvent,
  cloneState,
  type Trace,
  type TraceEvent,
  type TraceState,
} from "@traceviz/core";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

export type DraftEvent = DistributiveOmit<TraceEvent, "seq">;

export type TraceDraft = {
  algorithm: string;
  algorithmVersion: string;
  input: unknown;
  initialState: TraceState;
  events: readonly DraftEvent[];
};

function withSeq(event: DraftEvent, seq: number): TraceEvent {
  return { ...event, seq } as TraceEvent;
}

export function buildTrace(draft: TraceDraft): Trace {
  const events = draft.events.map((event, index) => withSeq(event, index));
  let state = cloneState(draft.initialState);
  for (const event of events) {
    state = applyEvent(state, event);
  }
  return {
    schemaVersion: TRACE_SCHEMA_VERSION,
    algorithm: draft.algorithm,
    algorithmVersion: draft.algorithmVersion,
    input: draft.input,
    initialState: cloneState(draft.initialState),
    events,
    finalState: state,
    summary: { eventCount: events.length, status: "completed" },
  };
}
