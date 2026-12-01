/**
 * VTA v1.2 contract types. Source of truth: docs/vta-spec.md.
 * The orchestrator creates this file in Phase 0; vta-core owns it from Phase 1.
 */

export type EventType =
  // arrays
  | "compare"
  | "swap"
  | "read"
  | "write"
  | "mark_sorted"
  | "set_range"
  | "probe"
  | "found"
  | "not_found"
  // graph
  | "enqueue"
  | "dequeue"
  | "visit"
  | "discover"
  // run mechanics
  | "checkpoint"
  | "call"
  | "return"
  // linked list
  | "alloc"
  | "set_next"
  | "set_head"
  | "read_next"
  | "read_value"
  // stack / queue
  | "push"
  | "pop";

export type SourceRef = { line: number };

export type TraceEvent = {
  seq: number;
  event_id: string;
  type: EventType;
  payload: Record<string, unknown>;
  source_ref?: SourceRef;
};

/** Pack inputs are data; each pack narrows this with its own schema. */
export type Input = Record<string, unknown>;

/** Replay state is a plain JSON object; packs define the fields they use. */
export type State = Record<string, unknown>;

/** The three algorithms named in the spec, plus pack program ids. */
export type CoreAlgo = "bubble_sort" | "binary_search" | "bfs";
export type Algo = CoreAlgo | (string & {});

export type Override =
  | { kind: "data"; atSeq: number; index: number; value: number }
  | { kind: "decision"; atBuiltinCall: number; returnValue: number | boolean };

export type Failure = {
  code: string;
  seq?: number;
  expected?: unknown;
  actual?: unknown;
  message: string;
};

export type RunStatus = "completed" | "error" | "limit";

export type Run = {
  id: string;
  algo: Algo;
  program: string;
  input: Input;
  overrides: Override[];
  parent?: { runId: string; seq: number };
  events: TraceEvent[];
  initial_state: State;
  final_state: State;
  status: RunStatus;
  failure?: Failure;
  summary: { event_count: number; steps: number };
};

/**
 * The spec names RunTree but does not define its shape. The conservative
 * reading is a parent link on each Run plus an id -> Run map (see HANDOFF.md).
 */
export type RunTree = {
  runs: Record<string, Run>;
  rootId: string;
};

export type ValidationStage =
  | "schema"
  | "sequence"
  | "replay"
  | "invariants"
  | "postconditions"
  | "limits";

export type ValidationError = {
  ok: false;
  stage: ValidationStage;
  seq?: number;
  code: string;
  expected?: unknown;
  actual?: unknown;
  message: string;
};

export type ValidationResult = { ok: true } | ValidationError;

export type OracleResult = {
  ok: boolean;
  code?: string;
  seq?: number;
  expected?: unknown;
  actual?: unknown;
  message?: string;
};

export type TrustLabel =
  | "Reference"
  | `Passes checks (${number} inputs)`
  | `Fails: ${string} @ step ${number}`
  | `Error: ${string}`
  | "Stopped: step limit";
