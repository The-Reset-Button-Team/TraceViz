/**
 * Trace validation. Stages run in contract order and the first failure is
 * returned:
 *   schema -> sequence -> replay -> invariants -> postconditions -> limits
 *
 * The validator never repairs a trace. It does not mutate the input run.
 */

import type {
  EventType,
  Failure,
  Input,
  OracleResult,
  Override,
  Run,
  RunStatus,
  State,
  TraceEvent,
  ValidationError,
  ValidationResult,
} from "./types";
import { canonicalJson, runIdSync } from "./canonical";
import { replayEvents, VtaError, type ReducerMap } from "./reducer";

export const EVENT_TYPES: readonly EventType[] = [
  "compare",
  "swap",
  "read",
  "write",
  "mark_sorted",
  "set_range",
  "probe",
  "found",
  "not_found",
  "enqueue",
  "dequeue",
  "visit",
  "discover",
  "checkpoint",
  "call",
  "return",
  "alloc",
  "set_next",
  "set_head",
  "read_next",
  "read_value",
  "push",
  "pop",
];

export type Limits = {
  maxSteps: number;
  maxEvents: number;
  maxCallDepth: number;
  maxArray: number;
  maxGraphNodes: number;
  maxGraphEdges: number;
  maxListNodes: number;
};

/** Spec section 4 hard limits. */
export const LIMITS: Readonly<Limits> = Object.freeze({
  maxSteps: 200_000,
  maxEvents: 5_000,
  maxCallDepth: 64,
  maxArray: 32,
  maxGraphNodes: 24,
  maxGraphEdges: 80,
  maxListNodes: 32,
});

export type InvariantContext = {
  run: Run;
  /** frames[0] is the initial state; frame i + 1 follows event i. */
  frames: readonly State[];
};

export type InvariantCheck = (context: InvariantContext) => OracleResult;

/** Pack oracle signature from the contract (spec section 10). */
export type PostconditionOracle = (input: Input, run: Run) => OracleResult;

export type ValidateRunOptions = {
  invariants?: readonly InvariantCheck[];
  oracle?: PostconditionOracle;
  reducers?: ReducerMap;
  limits?: Partial<Limits>;
};

type FailureDetails = {
  seq?: number;
  expected?: unknown;
  actual?: unknown;
};

function failure(
  stage: ValidationError["stage"],
  code: string,
  message: string,
  details?: FailureDetails,
): ValidationError {
  const error: ValidationError = { ok: false, stage, code, message };
  if (details !== undefined) {
    if (details.seq !== undefined) {
      error.seq = details.seq;
    }
    if (Object.hasOwn(details, "expected")) {
      error.expected = details.expected;
    }
    if (Object.hasOwn(details, "actual")) {
      error.actual = details.actual;
    }
  }
  return error;
}

function oracleDetails(result: OracleResult): FailureDetails {
  const details: FailureDetails = {};
  if (result.seq !== undefined) {
    details.seq = result.seq;
  }
  if (result.expected !== undefined) {
    details.expected = result.expected;
  }
  if (result.actual !== undefined) {
    details.actual = result.actual;
  }
  return details;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------
// Schema stage

class SchemaIssue extends Error {
  readonly seq: number | undefined;

  constructor(message: string, seq?: number) {
    super(message);
    this.name = "SchemaIssue";
    this.seq = seq;
  }
}

function schemaFail(message: string, seq?: number): never {
  throw new SchemaIssue(message, seq);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

function requireRecord(
  value: unknown,
  path: string,
  seq?: number,
): Record<string, unknown> {
  if (!isPlainRecord(value)) {
    schemaFail(`${path} must be an object`, seq);
  }
  return value;
}

function requireArray(value: unknown, path: string, seq?: number): unknown[] {
  if (!Array.isArray(value)) {
    schemaFail(`${path} must be an array`, seq);
  }
  return value;
}

function requireString(value: unknown, path: string, seq?: number): string {
  if (typeof value !== "string") {
    schemaFail(`${path} must be a string`, seq);
  }
  return value;
}

function requireNonEmptyString(
  value: unknown,
  path: string,
  seq?: number,
): string {
  const text = requireString(value, path, seq);
  if (text.length === 0) {
    schemaFail(`${path} must be a non-empty string`, seq);
  }
  return text;
}

function requireFiniteNumber(
  value: unknown,
  path: string,
  seq?: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    schemaFail(`${path} must be a finite number`, seq);
  }
  return value;
}

function requireInteger(value: unknown, path: string, seq?: number): number {
  const number = requireFiniteNumber(value, path, seq);
  if (!Number.isInteger(number)) {
    schemaFail(`${path} must be an integer`, seq);
  }
  return number;
}

function requireNonNegativeInteger(
  value: unknown,
  path: string,
  seq?: number,
): number {
  const number = requireInteger(value, path, seq);
  if (number < 0) {
    schemaFail(`${path} must be >= 0`, seq);
  }
  return number;
}

function requirePositiveInteger(
  value: unknown,
  path: string,
  seq?: number,
): number {
  const number = requireInteger(value, path, seq);
  if (number < 1) {
    schemaFail(`${path} must be >= 1`, seq);
  }
  return number;
}

function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  seq?: number,
): T {
  if (
    typeof value !== "string" ||
    !(allowed as readonly string[]).includes(value)
  ) {
    schemaFail(`${path} must be one of ${allowed.join(", ")}`, seq);
  }
  return value as T;
}

function requireJson(value: unknown, path: string, seq?: number): unknown {
  try {
    canonicalJson(value);
  } catch (error) {
    schemaFail(`${path} must be JSON: ${errorMessage(error)}`, seq);
  }
  return value;
}

function checkOnlyKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  seq?: number,
): void {
  const permitted = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!permitted.has(key)) {
      schemaFail(`${path} has unknown field ${key}`, seq);
    }
  }
}

function isJsonScalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function requireNodeRefValue(
  value: unknown,
  path: string,
  seq?: number,
): void {
  if (
    !(
      (typeof value === "string" && value.length > 0) ||
      (typeof value === "number" && Number.isInteger(value))
    )
  ) {
    schemaFail(`${path} must be a node id (non-empty string or integer)`, seq);
  }
}

function requireNullableStringValue(
  value: unknown,
  path: string,
  seq?: number,
): void {
  if (value === null) {
    return;
  }
  if (typeof value !== "string" || value.length === 0) {
    schemaFail(`${path} must be null or a non-empty string`, seq);
  }
}

function requireScalarArrayValue(
  value: unknown,
  path: string,
  seq?: number,
): void {
  const items = requireArray(value, path, seq);
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index] as unknown;
    if (!isJsonScalar(item)) {
      schemaFail(`${path}[${String(index)}] must be a JSON scalar`, seq);
    }
  }
}

function requireNumberPairValue(
  value: unknown,
  path: string,
  seq?: number,
): void {
  const items = requireArray(value, path, seq);
  if (items.length !== 2) {
    schemaFail(`${path} must contain exactly two numbers`, seq);
  }
  requireFiniteNumber(items[0] as unknown, `${path}[0]`, seq);
  requireFiniteNumber(items[1] as unknown, `${path}[1]`, seq);
}

type PayloadFieldKind =
  | "nonneg_int"
  | "int"
  | "number"
  | "nullable_number"
  | "nonempty_string"
  | "node"
  | "nullable_node"
  | "nullable_string"
  | "boolean"
  | "scalar"
  | "scalar_array"
  | "result"
  | "number_pair"
  | "json";

type PayloadField = {
  key: string;
  kind: PayloadFieldKind;
  optional?: boolean;
};

const PAYLOAD_FIELDS: Readonly<Record<EventType, readonly PayloadField[]>> = {
  compare: [
    { key: "i", kind: "nonneg_int" },
    { key: "j", kind: "nonneg_int" },
    { key: "left", kind: "number" },
    { key: "right", kind: "number" },
    { key: "result", kind: "result" },
  ],
  swap: [
    { key: "i", kind: "nonneg_int" },
    { key: "j", kind: "nonneg_int" },
    { key: "before", kind: "number_pair" },
    { key: "after", kind: "number_pair" },
  ],
  read: [
    { key: "index", kind: "nonneg_int" },
    { key: "value", kind: "number" },
  ],
  write: [
    { key: "index", kind: "nonneg_int" },
    { key: "old_value", kind: "number" },
    { key: "new_value", kind: "number" },
  ],
  mark_sorted: [{ key: "index", kind: "nonneg_int" }],
  set_range: [
    { key: "low", kind: "int" },
    { key: "high", kind: "int" },
  ],
  probe: [
    { key: "mid", kind: "nonneg_int" },
    { key: "value", kind: "number" },
    { key: "target", kind: "number" },
    { key: "result", kind: "result" },
  ],
  found: [{ key: "index", kind: "nonneg_int" }],
  not_found: [],
  // Shared event types: graph packs use `node`, stack/queue packs use `value`
  // (red-team escapes E15-E17). Exactly one key is required (see ONE_OF below).
  enqueue: [
    { key: "node", kind: "node", optional: true },
    { key: "value", kind: "number", optional: true },
  ],
  dequeue: [
    { key: "node", kind: "nullable_node", optional: true },
    { key: "value", kind: "nullable_number", optional: true },
  ],
  visit: [{ key: "node", kind: "node" }],
  discover: [
    { key: "from", kind: "node" },
    // `neighbors(v)` emits {from, to: null}; a real edge emits a node plus
    // `result` (whether the target was newly discovered).
    { key: "to", kind: "nullable_node" },
    { key: "result", kind: "boolean", optional: true },
  ],
  checkpoint: [{ key: "snapshot_id", kind: "nonempty_string" }],
  call: [
    { key: "fn", kind: "nonempty_string" },
    { key: "args", kind: "scalar_array" },
    { key: "depth", kind: "nonneg_int" },
    { key: "range", kind: "json", optional: true },
  ],
  return: [
    { key: "fn", kind: "nonempty_string" },
    { key: "value", kind: "scalar" },
    { key: "depth", kind: "nonneg_int" },
  ],
  alloc: [
    { key: "node", kind: "nonempty_string" },
    { key: "value", kind: "number" },
  ],
  set_next: [
    { key: "node", kind: "nonempty_string" },
    { key: "to", kind: "nullable_string" },
  ],
  set_head: [{ key: "node", kind: "nullable_string" }],
  read_next: [
    { key: "node", kind: "nonempty_string" },
    { key: "to", kind: "nullable_string" },
  ],
  read_value: [
    { key: "node", kind: "nonempty_string" },
    { key: "value", kind: "number" },
  ],
  // Graph DFS emits push/pop {node} (pop may be null on an empty stack);
  // stack packs emit push/pop {value}.
  push: [
    { key: "value", kind: "number", optional: true },
    { key: "node", kind: "node", optional: true },
  ],
  pop: [
    { key: "value", kind: "nullable_number", optional: true },
    { key: "node", kind: "nullable_node", optional: true },
  ],
};

/**
 * Shared event types whose payload is a discriminated pair: exactly one of the
 * listed keys must be present. Unknown keys are still rejected above.
 */
const PAYLOAD_ONE_OF: Readonly<
  Partial<Record<EventType, readonly (readonly string[])[]>>
> = {
  enqueue: [["node", "value"]],
  dequeue: [["node", "value"]],
  push: [["value", "node"]],
  pop: [["value", "node"]],
};

function checkPayloadField(
  value: unknown,
  kind: PayloadFieldKind,
  path: string,
  seq: number,
): void {
  switch (kind) {
    case "nonneg_int":
      requireNonNegativeInteger(value, path, seq);
      return;
    case "int":
      requireInteger(value, path, seq);
      return;
    case "number":
      requireFiniteNumber(value, path, seq);
      return;
    case "nullable_number":
      if (value !== null) {
        requireFiniteNumber(value, path, seq);
      }
      return;
    case "nonempty_string":
      requireNonEmptyString(value, path, seq);
      return;
    case "node":
      requireNodeRefValue(value, path, seq);
      return;
    case "nullable_node":
      if (value !== null) {
        requireNodeRefValue(value, path, seq);
      }
      return;
    case "boolean":
      if (typeof value !== "boolean") {
        schemaFail(`${path} must be a boolean`, seq);
      }
      return;
    case "nullable_string":
      requireNullableStringValue(value, path, seq);
      return;
    case "scalar":
      if (!isJsonScalar(value)) {
        schemaFail(`${path} must be a JSON scalar`, seq);
      }
      return;
    case "scalar_array":
      requireScalarArrayValue(value, path, seq);
      return;
    case "result":
      if (value !== -1 && value !== 0 && value !== 1) {
        schemaFail(`${path} must be -1, 0 or 1`, seq);
      }
      return;
    case "number_pair":
      requireNumberPairValue(value, path, seq);
      return;
    case "json":
      requireJson(value, path, seq);
      return;
    default: {
      const unreachable: never = kind;
      schemaFail(`${path} has unknown kind ${String(unreachable)}`, seq);
    }
  }
}

function checkPayload(
  type: EventType,
  payload: Record<string, unknown>,
  seq: number,
): void {
  const fields = PAYLOAD_FIELDS[type];
  const allowed = fields.map((field) => field.key);
  checkOnlyKeys(payload, allowed, `${type}.payload`, seq);
  for (const field of fields) {
    if (!Object.hasOwn(payload, field.key)) {
      if (field.optional === true) {
        continue;
      }
      schemaFail(`${type}.payload.${field.key} is required`, seq);
    }
    checkPayloadField(
      payload[field.key],
      field.kind,
      `${type}.payload.${field.key}`,
      seq,
    );
  }
  for (const group of PAYLOAD_ONE_OF[type] ?? []) {
    const present = group.filter((key) => Object.hasOwn(payload, key));
    if (present.length !== 1) {
      schemaFail(
        `${type}.payload must carry exactly one of ${group.join(", ")}`,
        seq,
      );
    }
  }
}

function parseEvent(value: unknown, index: number): TraceEvent {
  const path = `events[${String(index)}]`;
  const record = requireRecord(value, path, index);
  checkOnlyKeys(
    record,
    ["seq", "event_id", "type", "payload", "source_ref"],
    path,
    index,
  );
  const seq = requireNonNegativeInteger(
    record["seq"],
    `${path}.seq`,
    index,
  );
  requireNonEmptyString(record["event_id"], `${path}.event_id`, seq);
  const type = requireEnum(
    record["type"],
    EVENT_TYPES,
    `${path}.type`,
    seq,
  );
  const payload = requireRecord(record["payload"], `${path}.payload`, seq);
  checkPayload(type, payload, seq);

  if (Object.hasOwn(record, "source_ref")) {
    const source = requireRecord(
      record["source_ref"],
      `${path}.source_ref`,
      seq,
    );
    checkOnlyKeys(source, ["line"], `${path}.source_ref`, seq);
    requirePositiveInteger(
      source["line"],
      `${path}.source_ref.line`,
      seq,
    );
  }

  return record as unknown as TraceEvent;
}

function parseOverrides(value: unknown): Override[] {
  const items = requireArray(value, "overrides");
  const result: Override[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const path = `overrides[${String(index)}]`;
    const record = requireRecord(items[index], path);
    const kind = requireEnum(record["kind"], ["data", "decision"], `${path}.kind`);
    if (kind === "data") {
      checkOnlyKeys(record, ["kind", "atSeq", "index", "value"], path);
      result.push({
        kind: "data",
        atSeq: requireNonNegativeInteger(record["atSeq"], `${path}.atSeq`),
        index: requireNonNegativeInteger(record["index"], `${path}.index`),
        value: requireFiniteNumber(record["value"], `${path}.value`),
      });
    } else {
      checkOnlyKeys(record, ["kind", "atBuiltinCall", "returnValue"], path);
      const returnValue = record["returnValue"];
      if (
        typeof returnValue !== "number" &&
        typeof returnValue !== "boolean"
      ) {
        schemaFail(`${path}.returnValue must be a number or boolean`);
      }
      if (
        typeof returnValue === "number" &&
        !Number.isFinite(returnValue)
      ) {
        schemaFail(`${path}.returnValue must be a finite number`);
      }
      result.push({
        kind: "decision",
        atBuiltinCall: requireNonNegativeInteger(
          record["atBuiltinCall"],
          `${path}.atBuiltinCall`,
        ),
        returnValue,
      });
    }
  }
  return result;
}

function parseParent(value: unknown): { runId: string; seq: number } {
  const record = requireRecord(value, "parent");
  checkOnlyKeys(record, ["runId", "seq"], "parent");
  return {
    runId: requireNonEmptyString(record["runId"], "parent.runId"),
    seq: requireNonNegativeInteger(record["seq"], "parent.seq"),
  };
}

function parseFailure(value: unknown): Failure {
  const record = requireRecord(value, "failure");
  checkOnlyKeys(record, ["code", "seq", "expected", "actual", "message"], "failure");
  const failureValue: Failure = {
    code: requireNonEmptyString(record["code"], "failure.code"),
    message: requireNonEmptyString(record["message"], "failure.message"),
  };
  if (Object.hasOwn(record, "seq")) {
    failureValue.seq = requireNonNegativeInteger(record["seq"], "failure.seq");
  }
  if (Object.hasOwn(record, "expected")) {
    failureValue.expected = requireJson(record["expected"], "failure.expected");
  }
  if (Object.hasOwn(record, "actual")) {
    failureValue.actual = requireJson(record["actual"], "failure.actual");
  }
  return failureValue;
}

function parseState(value: unknown, path: string): State {
  const record = requireRecord(value, path);
  requireJson(record, path);
  return record as State;
}

function parseRun(value: unknown): Run {
  const record = requireRecord(value, "run");
  checkOnlyKeys(
    record,
    [
      "id",
      "algo",
      "program",
      "input",
      "overrides",
      "parent",
      "events",
      "initial_state",
      "final_state",
      "status",
      "failure",
      "summary",
    ],
    "run",
  );

  const id = requireNonEmptyString(record["id"], "run.id");
  const algo = requireNonEmptyString(record["algo"], "run.algo");
  const program = requireString(record["program"], "run.program");
  const inputRecord = requireRecord(record["input"], "run.input");
  requireJson(inputRecord, "run.input");
  const overrides = parseOverrides(record["overrides"]);

  const eventItems = requireArray(record["events"], "run.events");
  const events: TraceEvent[] = [];
  for (let index = 0; index < eventItems.length; index += 1) {
    events.push(parseEvent(eventItems[index], index));
  }

  const initial_state = parseState(record["initial_state"], "run.initial_state");
  const final_state = parseState(record["final_state"], "run.final_state");
  const status: RunStatus = requireEnum(
    record["status"],
    ["completed", "error", "limit"],
    "run.status",
  );

  const summaryRecord = requireRecord(record["summary"], "run.summary");
  checkOnlyKeys(summaryRecord, ["event_count", "steps"], "run.summary");
  const summary = {
    event_count: requireNonNegativeInteger(
      summaryRecord["event_count"],
      "run.summary.event_count",
    ),
    steps: requireNonNegativeInteger(
      summaryRecord["steps"],
      "run.summary.steps",
    ),
  };

  const run: Run = {
    id,
    algo,
    program,
    input: inputRecord as Input,
    overrides,
    events,
    initial_state,
    final_state,
    status,
    summary,
  };
  if (Object.hasOwn(record, "parent")) {
    run.parent = parseParent(record["parent"]);
  }
  if (Object.hasOwn(record, "failure")) {
    run.failure = parseFailure(record["failure"]);
  }
  return run;
}

// ---------------------------------------------------------------------------
// Sequence stage

const CANONICAL_RUN_ID = /^[0-9a-f]{64}$/;

function checkSequence(run: Run): ValidationError | null {
  for (let index = 0; index < run.events.length; index += 1) {
    const event = run.events[index];
    if (event === undefined) {
      return failure(
        "sequence",
        "missing_event",
        `missing event at index ${String(index)}`,
        { seq: index },
      );
    }
    if (event.seq !== index) {
      return failure(
        "sequence",
        "non_contiguous_seq",
        `event at index ${String(index)} has seq ${String(event.seq)}`,
        { seq: index, expected: index, actual: event.seq },
      );
    }
  }
  if (run.summary.event_count !== run.events.length) {
    return failure(
      "sequence",
      "event_count",
      `summary.event_count is ${String(run.summary.event_count)}, expected ${String(run.events.length)}`,
      { expected: run.events.length, actual: run.summary.event_count },
    );
  }
  // `steps` counts interpreter ticks; every event is emitted during a tick, so
  // a trace cannot have more events than steps (red-team escape E4). This is
  // the only monotone bound derivable from the trace itself.
  if (run.summary.steps < run.events.length) {
    return failure(
      "sequence",
      "steps",
      `summary.steps is ${String(run.summary.steps)}, less than event_count ${String(run.events.length)}`,
      { expected: run.events.length, actual: run.summary.steps },
    );
  }
  // `run.id` is the canonical hash of {program, input, overrides} (spec
  // section 8). Only enforce it when the id is a 64-hex digest, so ids that
  // are not canonical hashes stay accepted (red-team escape E5).
  if (CANONICAL_RUN_ID.test(run.id)) {
    const expectedId = runIdSync(run.program, run.input, run.overrides);
    if (run.id !== expectedId) {
      return failure(
        "sequence",
        "run_id",
        `run.id does not match the canonical hash of {program, input, overrides}`,
        { expected: expectedId, actual: run.id },
      );
    }
  }
  if (
    run.failure?.seq !== undefined &&
    (run.failure.seq < 0 || run.failure.seq > run.events.length)
  ) {
    return failure(
      "sequence",
      "failure_seq",
      `failure.seq ${String(run.failure.seq)} is outside [0, ${String(run.events.length)}]`,
      { expected: run.events.length, actual: run.failure.seq },
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// Replay stage

type ReplayOutcome =
  | { frames: State[] }
  | { error: ValidationError };

/**
 * The emitter's stable id is `ev_` + seq zero-padded to at least 4 digits, and
 * ids must be unique (red-team escape E6). This is checked at the replay stage
 * so a stateful mutation whose replay already fails reports the more specific
 * replay error first.
 */
function checkEventIds(run: Run): ValidationError | null {
  const seen = new Set<string>();
  for (const event of run.events) {
    const expected = `ev_${String(event.seq).padStart(4, "0")}`;
    if (event.event_id !== expected) {
      return failure(
        "replay",
        "event_id",
        `event_id ${JSON.stringify(event.event_id)} at seq ${String(event.seq)} does not match ${JSON.stringify(expected)}`,
        { seq: event.seq, expected, actual: event.event_id },
      );
    }
    if (seen.has(event.event_id)) {
      return failure(
        "replay",
        "duplicate_event_id",
        `event_id ${JSON.stringify(event.event_id)} is not unique`,
        { seq: event.seq, actual: event.event_id },
      );
    }
    seen.add(event.event_id);
  }
  return null;
}

function checkReplay(run: Run, options: ValidateRunOptions): ReplayOutcome {
  const idError = checkEventIds(run);
  if (idError !== null) {
    return { error: idError };
  }
  let frames: State[];
  try {
    frames = replayEvents(
      run.initial_state,
      run.events,
      options.reducers === undefined
        ? undefined
        : { reducers: options.reducers },
    );
  } catch (error) {
    if (error instanceof VtaError) {
      const details: FailureDetails = { seq: error.seq };
      if (error.expected !== undefined) {
        details.expected = error.expected;
      }
      if (error.actual !== undefined) {
        details.actual = error.actual;
      }
      return {
        error: failure("replay", error.code, error.message, details),
      };
    }
    return {
      error: failure(
        "replay",
        "replay_error",
        `replay failed: ${errorMessage(error)}`,
      ),
    };
  }

  const replayed = frames[frames.length - 1];
  try {
    if (
      replayed === undefined ||
      canonicalJson(replayed) !== canonicalJson(run.final_state)
    ) {
      return {
        error: failure(
          "replay",
          "final_state",
          "replayed final state does not match run.final_state",
          { expected: run.final_state, actual: replayed },
        ),
      };
    }
  } catch (error) {
    return {
      error: failure(
        "replay",
        "non_json_state",
        `replay produced a non-JSON state: ${errorMessage(error)}`,
      ),
    };
  }

  return { frames };
}

// ---------------------------------------------------------------------------
// Invariants stage

function checkInvariants(
  run: Run,
  frames: readonly State[],
  checks: readonly InvariantCheck[],
): ValidationError | null {
  for (const check of checks) {
    let result: OracleResult;
    try {
      result = check({ run, frames });
    } catch (error) {
      return failure(
        "invariants",
        "invariant_error",
        `invariant threw: ${errorMessage(error)}`,
      );
    }
    if (!result.ok) {
      return failure(
        "invariants",
        result.code ?? "invariant",
        result.message ?? "invariant failed",
        oracleDetails(result),
      );
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Postconditions stage

function checkPostconditions(
  run: Run,
  options: ValidateRunOptions,
): ValidationError | null {
  // Postconditions judge a finished computation. A run stopped by a limit or
  // a runtime error is judged by its own failure instead.
  if (run.status !== "completed") {
    return null;
  }
  const oracle = options.oracle;
  if (oracle === undefined) {
    return null;
  }
  let result: OracleResult;
  try {
    result = oracle(run.input, run);
  } catch (error) {
    return failure(
      "postconditions",
      "oracle_error",
      `oracle threw: ${errorMessage(error)}`,
    );
  }
  if (!result.ok) {
    return failure(
      "postconditions",
      result.code ?? "postcondition",
      result.message ?? "postcondition failed",
      oracleDetails(result),
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// Limits stage

function resolveLimits(overrides?: Partial<Limits>): Limits {
  return {
    maxSteps: overrides?.maxSteps ?? LIMITS.maxSteps,
    maxEvents: overrides?.maxEvents ?? LIMITS.maxEvents,
    maxCallDepth: overrides?.maxCallDepth ?? LIMITS.maxCallDepth,
    maxArray: overrides?.maxArray ?? LIMITS.maxArray,
    maxGraphNodes: overrides?.maxGraphNodes ?? LIMITS.maxGraphNodes,
    maxGraphEdges: overrides?.maxGraphEdges ?? LIMITS.maxGraphEdges,
    maxListNodes: overrides?.maxListNodes ?? LIMITS.maxListNodes,
  };
}

function checkStateSizes(
  state: State,
  limits: Limits,
  label: string,
): ValidationError | null {
  const array = state["array"];
  if (Array.isArray(array) && array.length > limits.maxArray) {
    return failure(
      "limits",
      "limit.array",
      `${label}.array has ${String(array.length)} elements, max ${String(limits.maxArray)}`,
      { expected: limits.maxArray, actual: array.length },
    );
  }
  const nodes = state["nodes"];
  if (isPlainRecord(nodes)) {
    const count = Object.keys(nodes).length;
    if (count > limits.maxListNodes) {
      return failure(
        "limits",
        "limit.list_nodes",
        `${label}.nodes has ${String(count)} nodes, max ${String(limits.maxListNodes)}`,
        { expected: limits.maxListNodes, actual: count },
      );
    }
  }
  return null;
}

function checkLimits(run: Run, limits: Limits): ValidationError | null {
  if (run.events.length > limits.maxEvents) {
    return failure(
      "limits",
      "limit.events",
      `run has ${String(run.events.length)} events, max ${String(limits.maxEvents)}`,
      { expected: limits.maxEvents, actual: run.events.length },
    );
  }
  if (run.summary.steps > limits.maxSteps) {
    return failure(
      "limits",
      "limit.steps",
      `run has ${String(run.summary.steps)} steps, max ${String(limits.maxSteps)}`,
      { expected: limits.maxSteps, actual: run.summary.steps },
    );
  }

  let maxDepth = 0;
  for (const event of run.events) {
    if (event.type !== "call") {
      continue;
    }
    const depth = event.payload["depth"];
    if (typeof depth === "number" && Number.isInteger(depth)) {
      maxDepth = Math.max(maxDepth, depth + 1);
    }
  }
  if (maxDepth > limits.maxCallDepth) {
    return failure(
      "limits",
      "limit.call_depth",
      `call depth ${String(maxDepth)} exceeds ${String(limits.maxCallDepth)}`,
      { expected: limits.maxCallDepth, actual: maxDepth },
    );
  }

  const inputNodes = run.input["nodes"];
  const inputEdges = run.input["edges"];
  if (Array.isArray(inputNodes) && inputNodes.length > limits.maxGraphNodes) {
    return failure(
      "limits",
      "limit.graph_nodes",
      `graph has ${String(inputNodes.length)} nodes, max ${String(limits.maxGraphNodes)}`,
      { expected: limits.maxGraphNodes, actual: inputNodes.length },
    );
  }
  if (Array.isArray(inputEdges) && inputEdges.length > limits.maxGraphEdges) {
    return failure(
      "limits",
      "limit.graph_edges",
      `graph has ${String(inputEdges.length)} edges, max ${String(limits.maxGraphEdges)}`,
      { expected: limits.maxGraphEdges, actual: inputEdges.length },
    );
  }

  const initialSizes = checkStateSizes(run.initial_state, limits, "initial_state");
  if (initialSizes !== null) {
    return initialSizes;
  }
  const finalSizes = checkStateSizes(run.final_state, limits, "final_state");
  if (finalSizes !== null) {
    return finalSizes;
  }

  if (run.status === "error" && run.failure === undefined) {
    return failure(
      "limits",
      "error_without_failure",
      'a run with status "error" must carry a failure',
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// Entry point

/**
 * Validate a run. Returns the first failing stage or `{ ok: true }`.
 * The input is never mutated. Postconditions are skipped when no oracle is
 * supplied and when the run did not complete.
 */
export function validateRun(
  value: unknown,
  options: ValidateRunOptions = {},
): ValidationResult {
  let run: Run;
  try {
    run = parseRun(value);
  } catch (error) {
    if (error instanceof SchemaIssue) {
      return failure(
        "schema",
        "schema",
        error.message,
        error.seq === undefined ? undefined : { seq: error.seq },
      );
    }
    return failure("schema", "schema", errorMessage(error));
  }

  const sequenceError = checkSequence(run);
  if (sequenceError !== null) {
    return sequenceError;
  }

  const replay = checkReplay(run, options);
  if ("error" in replay) {
    return replay.error;
  }

  const invariantError = checkInvariants(
    run,
    replay.frames,
    options.invariants ?? [],
  );
  if (invariantError !== null) {
    return invariantError;
  }

  const postconditionError = checkPostconditions(run, options);
  if (postconditionError !== null) {
    return postconditionError;
  }

  return checkLimits(run, resolveLimits(options.limits)) ?? { ok: true };
}
