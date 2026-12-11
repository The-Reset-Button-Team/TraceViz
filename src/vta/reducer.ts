/**
 * Pure replay reducer for VTA v1.2 events.
 *
 * `applyEvent` never mutates its input state. Every core event asserts its
 * pre-state (and, where the payload is redundant, its post-state) and throws a
 * typed `VtaError` on an illegal transition. Packs extend replay with
 * `registerReducer(type, fn)`; a registered reducer takes precedence over the
 * built-in one for that event type.
 */

import type {
  CallFrame,
  EventType,
  JsonScalar,
  LinkedNode,
  NodeRef,
  State,
  TraceEvent,
} from "./types";

export type VtaErrorCode =
  | "invalid_payload"
  | "invalid_transition"
  | "missing_state"
  | "type_mismatch"
  | "out_of_bounds"
  | "prestate_mismatch"
  | "poststate_mismatch"
  | "empty_container"
  | "unknown_node"
  | "unknown_event"
  | "duplicate"
  | "call_stack"
  | "invalid_index";

export type VtaErrorDetails = {
  expected?: unknown;
  actual?: unknown;
};

/** Typed replay failure. `seq` is the event sequence number being applied. */
export class VtaError extends Error {
  readonly code: VtaErrorCode;
  readonly seq: number;
  readonly expected?: unknown;
  readonly actual?: unknown;

  constructor(
    code: VtaErrorCode,
    seq: number,
    message: string,
    details?: VtaErrorDetails,
  ) {
    super(message);
    this.name = "VtaError";
    this.code = code;
    this.seq = seq;
    if (details !== undefined && Object.hasOwn(details, "expected")) {
      this.expected = details.expected;
    }
    if (details !== undefined && Object.hasOwn(details, "actual")) {
      this.actual = details.actual;
    }
  }
}

export type EventReducer = (state: State, event: TraceEvent) => State;
export type ReducerMap = Readonly<Partial<Record<EventType, EventReducer>>>;

function fail(
  code: VtaErrorCode,
  seq: number,
  message: string,
  details?: VtaErrorDetails,
): never {
  throw new VtaError(code, seq, message, details);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

function cloneValue(value: unknown, seen: Map<object, unknown>): unknown {
  if (Array.isArray(value)) {
    const existing = seen.get(value);
    if (existing !== undefined) {
      return existing;
    }
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) {
      copy.push(cloneValue(item, seen));
    }
    return copy;
  }
  if (value !== null && typeof value === "object") {
    const existing = seen.get(value);
    if (existing !== undefined) {
      return existing;
    }
    const copy: Record<string, unknown> = {};
    seen.set(value, copy);
    for (const key of Object.keys(value)) {
      // Assigning `copy["__proto__"]` would invoke the prototype setter and
      // drop the key. Define an own data property instead so an own
      // `__proto__` key survives replay (red-team escape E8).
      Object.defineProperty(copy, key, {
        value: cloneValue(
          (value as Record<string, unknown>)[key],
          seen,
        ),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    // Preserve symbol-keyed replay bookkeeping (the transient call stack).
    for (const symbol of Object.getOwnPropertySymbols(value)) {
      Object.defineProperty(copy, symbol, {
        value: cloneValue(
          (value as Record<symbol, unknown>)[symbol],
          seen,
        ),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return copy;
  }
  return value;
}

/** Deep clone of a JSON-shaped state. Replay always operates on a clone. */
export function cloneState(state: State): State {
  return cloneValue(state, new Map<object, unknown>()) as State;
}

// ---------------------------------------------------------------------------
// Payload readers

function payloadField(
  event: TraceEvent,
  key: string,
): unknown {
  if (!Object.hasOwn(event.payload, key)) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} is required`,
    );
  }
  return event.payload[key];
}

function requireNumber(event: TraceEvent, key: string): number {
  const value = payloadField(event, key);
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be a finite number`,
      { actual: value },
    );
  }
  return value;
}

function requireInteger(event: TraceEvent, key: string): number {
  const value = requireNumber(event, key);
  if (!Number.isInteger(value)) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be an integer`,
      { actual: value },
    );
  }
  return value;
}

function requireNonNegativeInteger(event: TraceEvent, key: string): number {
  const value = requireInteger(event, key);
  if (value < 0) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be >= 0`,
      { actual: value },
    );
  }
  return value;
}

function requireNonEmptyString(event: TraceEvent, key: string): string {
  const value = payloadField(event, key);
  if (typeof value !== "string" || value.length === 0) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be a non-empty string`,
      { actual: value },
    );
  }
  return value;
}

function isJsonScalar(value: unknown): value is JsonScalar {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function requireScalar(event: TraceEvent, key: string): JsonScalar {
  const value = payloadField(event, key);
  if (!isJsonScalar(value)) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be a JSON scalar`,
      { actual: value },
    );
  }
  return value;
}

function requireScalarArray(event: TraceEvent, key: string): JsonScalar[] {
  const value = payloadField(event, key);
  if (!Array.isArray(value)) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be an array`,
      { actual: value },
    );
  }
  const result: JsonScalar[] = [];
  for (const item of value) {
    if (!isJsonScalar(item)) {
      fail(
        "invalid_payload",
        event.seq,
        `${event.type}.payload.${key} must contain only JSON scalars`,
        { actual: item },
      );
    }
    result.push(item);
  }
  return result;
}

function isNodeRef(value: unknown): value is NodeRef {
  return (
    (typeof value === "string" && value.length > 0) ||
    (typeof value === "number" && Number.isInteger(value))
  );
}

function requireNodeRef(event: TraceEvent, key: string): NodeRef {
  const value = payloadField(event, key);
  if (!isNodeRef(value)) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be a node id (string or integer)`,
      { actual: value },
    );
  }
  return value;
}

function requireNullableString(
  event: TraceEvent,
  key: string,
): string | null {
  const value = payloadField(event, key);
  if (value === null) {
    return null;
  }
  if (typeof value !== "string" || value.length === 0) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be null or a non-empty string`,
      { actual: value },
    );
  }
  return value;
}

function requireResult(event: TraceEvent): -1 | 0 | 1 {
  const value = payloadField(event, "result");
  if (value !== -1 && value !== 0 && value !== 1) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.result must be -1, 0 or 1`,
      { actual: value },
    );
  }
  return value;
}

function requireNumberPair(
  event: TraceEvent,
  key: string,
): [number, number] {
  const value = payloadField(event, key);
  if (!Array.isArray(value) || value.length !== 2) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be a pair of numbers`,
      { actual: value },
    );
  }
  const first = value[0] as unknown;
  const second = value[1] as unknown;
  if (
    typeof first !== "number" ||
    !Number.isFinite(first) ||
    typeof second !== "number" ||
    !Number.isFinite(second)
  ) {
    fail(
      "invalid_payload",
      event.seq,
      `${event.type}.payload.${key} must be a pair of finite numbers`,
      { actual: value },
    );
  }
  return [first, second];
}

function sign(value: number): -1 | 0 | 1 {
  if (value < 0) {
    return -1;
  }
  if (value > 0) {
    return 1;
  }
  return 0;
}

/**
 * Compatibility: some interpreter worlds carry the `arr` alias next to the
 * canonical `array`. Core array-mutating reducers keep a present alias in sync
 * so replay and stateAt agree; a pack with other aliases maintains them in its
 * own reducers.
 */
function syncArrayAlias(state: State): void {
  if (!Array.isArray(state["arr"])) {
    return;
  }
  const array = state["array"];
  if (Array.isArray(array)) {
    state["arr"] = [...(array as number[])];
  }
}

// ---------------------------------------------------------------------------
// State readers

function numberArrayField(
  state: State,
  key: string,
  event: TraceEvent,
): number[] {
  const value = state[key];
  if (!Array.isArray(value)) {
    fail("missing_state", event.seq, `state.${key} must be an array`);
  }
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index] as unknown;
    if (typeof item !== "number" || !Number.isFinite(item)) {
      fail(
        "missing_state",
        event.seq,
        `state.${key}[${String(index)}] must be a finite number`,
        { actual: item },
      );
    }
  }
  return value as number[];
}

function numberListField(
  state: State,
  key: string,
  event: TraceEvent,
): number[] {
  const value = state[key];
  if (value === undefined) {
    const created: number[] = [];
    state[key] = created;
    return created;
  }
  return numberArrayField(state, key, event);
}

function nodeRefListField(
  state: State,
  key: string,
  event: TraceEvent,
): NodeRef[] {
  const value = state[key];
  if (value === undefined) {
    const created: NodeRef[] = [];
    state[key] = created;
    return created;
  }
  if (!Array.isArray(value)) {
    fail("missing_state", event.seq, `state.${key} must be an array`);
  }
  for (const item of value) {
    if (!isNodeRef(item)) {
      fail(
        "missing_state",
        event.seq,
        `state.${key} must contain only node ids`,
        { actual: item },
      );
    }
  }
  return value as NodeRef[];
}

function linkedNodes(
  state: State,
  event: TraceEvent,
  create: boolean,
): Record<string, LinkedNode> {
  const value = state["nodes"];
  if (value === undefined) {
    if (!create) {
      fail("missing_state", event.seq, "state.nodes is missing");
    }
    const created: Record<string, LinkedNode> = {};
    state["nodes"] = created;
    return created;
  }
  if (!isPlainRecord(value)) {
    fail("missing_state", event.seq, "state.nodes must be an object");
  }
  return value as Record<string, LinkedNode>;
}

function linkedNode(
  nodes: Record<string, LinkedNode>,
  nodeId: string,
  event: TraceEvent,
): LinkedNode {
  const node = nodes[nodeId];
  if (node === undefined) {
    fail("unknown_node", event.seq, `node ${nodeId} does not exist`, {
      actual: nodeId,
    });
  }
  if (!isPlainRecord(node)) {
    fail("missing_state", event.seq, `node ${nodeId} must be an object`);
  }
  const value = node["value"];
  const next = node["next"];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(
      "missing_state",
      event.seq,
      `node ${nodeId}.value must be a finite number`,
    );
  }
  if (next !== null && (typeof next !== "string" || next.length === 0)) {
    fail(
      "missing_state",
      event.seq,
      `node ${nodeId}.next must be null or a non-empty string`,
    );
  }
  return node as LinkedNode;
}

/**
 * The call stack is replay bookkeeping, not interpreter world state: the
 * interpreter's `initial_state`/`final_state` do not carry `call_stack`. Keep
 * it on a symbol so it never surfaces in canonical state (which would make a
 * valid recursive run's final_state mismatch), while still tracking depth and
 * frame identity across events. If a caller *does* provide a string
 * `call_stack`, that field is updated in place as before.
 */
const CALL_STACK: unique symbol = Symbol("vta.call_stack");

type CallStackCarrier = State & { [CALL_STACK]?: CallFrame[] };

function callStackField(state: State, event: TraceEvent): CallFrame[] {
  const carrier = state as CallStackCarrier;
  const transient = carrier[CALL_STACK];
  if (transient !== undefined) {
    return transient;
  }
  const value = state["call_stack"];
  if (value !== undefined) {
    if (!Array.isArray(value)) {
      fail("missing_state", event.seq, "state.call_stack must be an array");
    }
    carrier[CALL_STACK] = value as CallFrame[];
    return value as CallFrame[];
  }
  const created: CallFrame[] = [];
  carrier[CALL_STACK] = created;
  return created;
}

function requireIndex(
  array: readonly unknown[],
  index: number,
  event: TraceEvent,
  context: string,
): void {
  if (index < 0 || index >= array.length) {
    fail(
      "out_of_bounds",
      event.seq,
      `${context}: index ${String(index)} is out of bounds for length ${String(array.length)}`,
      { expected: array.length, actual: index },
    );
  }
}

// ---------------------------------------------------------------------------
// Core reducers

function reduceCompare(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const i = requireNonNegativeInteger(event, "i");
  const j = requireNonNegativeInteger(event, "j");
  const left = requireNumber(event, "left");
  const right = requireNumber(event, "right");
  const result = requireResult(event);

  requireIndex(array, i, event, "compare");
  requireIndex(array, j, event, "compare");
  if (array[i] !== left) {
    fail(
      "prestate_mismatch",
      event.seq,
      `compare: array[${String(i)}] is ${String(array[i])}, expected ${String(left)}`,
      { expected: left, actual: array[i] },
    );
  }
  if (array[j] !== right) {
    fail(
      "prestate_mismatch",
      event.seq,
      `compare: array[${String(j)}] is ${String(array[j])}, expected ${String(right)}`,
      { expected: right, actual: array[j] },
    );
  }
  if (result !== sign(left - right)) {
    fail(
      "prestate_mismatch",
      event.seq,
      `compare: result ${String(result)} does not match ${String(left)} vs ${String(right)}`,
      { expected: sign(left - right), actual: result },
    );
  }
}

function reduceSwap(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const i = requireNonNegativeInteger(event, "i");
  const j = requireNonNegativeInteger(event, "j");
  const before = requireNumberPair(event, "before");
  const after = requireNumberPair(event, "after");

  requireIndex(array, i, event, "swap");
  requireIndex(array, j, event, "swap");
  if (array[i] !== before[0] || array[j] !== before[1]) {
    fail(
      "prestate_mismatch",
      event.seq,
      `swap: pre-state is [${String(array[i])}, ${String(array[j])}], expected [${String(before[0])}, ${String(before[1])}]`,
      { expected: before, actual: [array[i], array[j]] },
    );
  }
  if (after[0] !== before[1] || after[1] !== before[0]) {
    fail(
      "poststate_mismatch",
      event.seq,
      `swap: after must be the reversed before pair`,
      { expected: [before[1], before[0]], actual: after },
    );
  }
  array[i] = after[0];
  array[j] = after[1];
  if (array[i] !== after[0] || array[j] !== after[1]) {
    fail(
      "poststate_mismatch",
      event.seq,
      "swap: replay did not reproduce the declared after pair",
      { expected: after, actual: [array[i], array[j]] },
    );
  }
  syncArrayAlias(state);
}

function reduceRead(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const index = requireNonNegativeInteger(event, "index");
  const value = requireNumber(event, "value");
  requireIndex(array, index, event, "read");
  if (array[index] !== value) {
    fail(
      "prestate_mismatch",
      event.seq,
      `read: array[${String(index)}] is ${String(array[index])}, expected ${String(value)}`,
      { expected: value, actual: array[index] },
    );
  }
}

function reduceWrite(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const index = requireNonNegativeInteger(event, "index");
  const oldValue = requireNumber(event, "old_value");
  const newValue = requireNumber(event, "new_value");
  requireIndex(array, index, event, "write");
  if (array[index] !== oldValue) {
    fail(
      "prestate_mismatch",
      event.seq,
      `write: array[${String(index)}] is ${String(array[index])}, expected old_value ${String(oldValue)}`,
      { expected: oldValue, actual: array[index] },
    );
  }
  array[index] = newValue;
  syncArrayAlias(state);
}

function reduceMarkSorted(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const index = requireNonNegativeInteger(event, "index");
  requireIndex(array, index, event, "mark_sorted");
  const sorted = numberListField(state, "sorted", event);
  if (sorted.includes(index)) {
    fail(
      "duplicate",
      event.seq,
      `mark_sorted: index ${String(index)} was already marked`,
      { actual: index },
    );
  }
  sorted.push(index);
}

function reduceSetRange(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const low = requireInteger(event, "low");
  const high = requireInteger(event, "high");
  if (low < 0 || low > array.length) {
    fail(
      "out_of_bounds",
      event.seq,
      `set_range: low ${String(low)} is outside [0, ${String(array.length)}]`,
      { expected: array.length, actual: low },
    );
  }
  if (high < -1 || high >= array.length) {
    fail(
      "out_of_bounds",
      event.seq,
      `set_range: high ${String(high)} is outside [-1, ${String(array.length - 1)}]`,
      { expected: array.length - 1, actual: high },
    );
  }
  state["low"] = low;
  state["high"] = high;
}

function reduceProbe(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const mid = requireNonNegativeInteger(event, "mid");
  const value = requireNumber(event, "value");
  const target = requireNumber(event, "target");
  const result = requireResult(event);
  const stateTarget = state["target"];
  if (typeof stateTarget !== "number" || !Number.isFinite(stateTarget)) {
    fail("missing_state", event.seq, "state.target must be a finite number");
  }
  requireIndex(array, mid, event, "probe");
  if (array[mid] !== value) {
    fail(
      "prestate_mismatch",
      event.seq,
      `probe: array[${String(mid)}] is ${String(array[mid])}, expected ${String(value)}`,
      { expected: value, actual: array[mid] },
    );
  }
  if (stateTarget !== target) {
    fail(
      "prestate_mismatch",
      event.seq,
      `probe: target is ${String(stateTarget)}, expected ${String(target)}`,
      { expected: stateTarget, actual: target },
    );
  }
  if (result !== sign(target - value)) {
    fail(
      "prestate_mismatch",
      event.seq,
      `probe: result ${String(result)} does not match target ${String(target)} vs value ${String(value)}`,
      { expected: sign(target - value), actual: result },
    );
  }
}

function reduceFound(state: State, event: TraceEvent): void {
  const array = numberArrayField(state, "array", event);
  const index = requireNonNegativeInteger(event, "index");
  const target = state["target"];
  if (typeof target !== "number" || !Number.isFinite(target)) {
    fail("missing_state", event.seq, "state.target must be a finite number");
  }
  requireIndex(array, index, event, "found");
  if (array[index] !== target) {
    fail(
      "prestate_mismatch",
      event.seq,
      `found: array[${String(index)}] is ${String(array[index])}, expected target ${String(target)}`,
      { expected: target, actual: array[index] },
    );
  }
  state["found"] = index;
}

function reduceNotFound(state: State, _event: TraceEvent): void {
  state["found"] = null;
}

function reduceEnqueue(state: State, event: TraceEvent): void {
  const node = requireNodeRef(event, "node");
  const queue = nodeRefListField(state, "queue", event);
  queue.push(node);
}

function reduceDequeue(state: State, event: TraceEvent): void {
  const node = requireNodeRef(event, "node");
  const queue = nodeRefListField(state, "queue", event);
  const head = queue[0];
  if (head === undefined) {
    fail("empty_container", event.seq, "dequeue: queue is empty");
  }
  if (head !== node) {
    fail(
      "prestate_mismatch",
      event.seq,
      `dequeue: queue head is ${String(head)}, expected ${String(node)}`,
      { expected: head, actual: node },
    );
  }
  state["queue"] = queue.slice(1);
}

function reduceVisit(state: State, event: TraceEvent): void {
  const node = requireNodeRef(event, "node");
  const visited = nodeRefListField(state, "visited", event);
  visited.push(node);
}

function reduceDiscover(_state: State, event: TraceEvent): void {
  requireNodeRef(event, "from");
  requireNodeRef(event, "to");
}

function reduceCheckpoint(_state: State, event: TraceEvent): void {
  requireNonEmptyString(event, "snapshot_id");
}

function reduceCall(state: State, event: TraceEvent): void {
  const fn = requireNonEmptyString(event, "fn");
  const args = requireScalarArray(event, "args");
  const depth = requireNonNegativeInteger(event, "depth");
  const stack = callStackField(state, event);
  // Two emitter conventions are accepted (red-team escapes E13/E14):
  //   0-based: the first user call is depth 0, so depth === stack.length;
  //   1-based: the first user call is depth 1, so depth === stack.length + 1.
  // Anything else is an anomaly and is rejected.
  if (depth !== stack.length && depth !== stack.length + 1) {
    fail(
      "call_stack",
      event.seq,
      `call: depth ${String(depth)} does not match stack height ${String(stack.length)}`,
      { expected: stack.length, actual: depth },
    );
  }
  const frame: CallFrame = { fn, depth, args: [...args] };
  if (Object.hasOwn(event.payload, "range")) {
    frame.range = cloneValue(event.payload["range"], new Map<object, unknown>());
  }
  stack.push(frame);
}

function reduceReturn(state: State, event: TraceEvent): void {
  const fn = requireNonEmptyString(event, "fn");
  const depth = requireNonNegativeInteger(event, "depth");
  requireScalar(event, "value");
  const stack = callStackField(state, event);
  const top = stack[stack.length - 1];
  if (top === undefined) {
    fail("call_stack", event.seq, "return: call stack is empty");
  }
  // Match the same two conventions as `reduceCall`: 0-based (depth ===
  // stack.length - 1) and 1-based (depth === stack.length). `top.depth` keeps
  // the convention anchored to the matching call event, so mixed-depth
  // anomalies are still rejected (red-team escapes E13/E14).
  if (
    (depth !== stack.length - 1 && depth !== stack.length) ||
    top.fn !== fn ||
    top.depth !== depth
  ) {
    fail(
      "call_stack",
      event.seq,
      `return: frame does not match the stack top`,
      { expected: { fn: top.fn, depth: top.depth }, actual: { fn, depth } },
    );
  }
  stack.pop();
}

function reduceAlloc(state: State, event: TraceEvent): void {
  const nodeId = requireNonEmptyString(event, "node");
  const value = requireNumber(event, "value");
  const nodes = linkedNodes(state, event, true);
  if (Object.hasOwn(nodes, nodeId)) {
    fail(
      "duplicate",
      event.seq,
      `alloc: node ${nodeId} already exists`,
      { actual: nodeId },
    );
  }
  nodes[nodeId] = { value, next: null };
}

function reduceSetNext(state: State, event: TraceEvent): void {
  const nodeId = requireNonEmptyString(event, "node");
  const to = requireNullableString(event, "to");
  const nodes = linkedNodes(state, event, false);
  const node = linkedNode(nodes, nodeId, event);
  if (to !== null && !Object.hasOwn(nodes, to)) {
    fail(
      "unknown_node",
      event.seq,
      `set_next: target node ${to} does not exist`,
      { actual: to },
    );
  }
  node.next = to;
}

function reduceSetHead(state: State, event: TraceEvent): void {
  const nodeId = requireNullableString(event, "node");
  if (nodeId !== null) {
    const nodes = linkedNodes(state, event, false);
    linkedNode(nodes, nodeId, event);
  }
  state["head"] = nodeId;
}

function reduceReadNext(state: State, event: TraceEvent): void {
  const nodeId = requireNonEmptyString(event, "node");
  const to = requireNullableString(event, "to");
  const nodes = linkedNodes(state, event, false);
  const node = linkedNode(nodes, nodeId, event);
  if (node.next !== to) {
    fail(
      "prestate_mismatch",
      event.seq,
      `read_next: node ${nodeId}.next is ${String(node.next)}, expected ${String(to)}`,
      { expected: node.next, actual: to },
    );
  }
}

function reduceReadValue(state: State, event: TraceEvent): void {
  const nodeId = requireNonEmptyString(event, "node");
  const value = requireNumber(event, "value");
  const nodes = linkedNodes(state, event, false);
  const node = linkedNode(nodes, nodeId, event);
  if (node.value !== value) {
    fail(
      "prestate_mismatch",
      event.seq,
      `read_value: node ${nodeId}.value is ${String(node.value)}, expected ${String(value)}`,
      { expected: node.value, actual: value },
    );
  }
}

function reducePush(state: State, event: TraceEvent): void {
  const value = requireNumber(event, "value");
  const stack = numberListField(state, "stack", event);
  stack.push(value);
}

function reducePop(state: State, event: TraceEvent): void {
  const value = requireNumber(event, "value");
  const stack = numberListField(state, "stack", event);
  const top = stack[stack.length - 1];
  if (top === undefined) {
    fail("empty_container", event.seq, "pop: stack is empty");
  }
  if (top !== value) {
    fail(
      "prestate_mismatch",
      event.seq,
      `pop: stack top is ${String(top)}, expected ${String(value)}`,
      { expected: top, actual: value },
    );
  }
  stack.pop();
}

function reduceCore(state: State, event: TraceEvent): void {
  switch (event.type) {
    case "compare":
      reduceCompare(state, event);
      return;
    case "swap":
      reduceSwap(state, event);
      return;
    case "read":
      reduceRead(state, event);
      return;
    case "write":
      reduceWrite(state, event);
      return;
    case "mark_sorted":
      reduceMarkSorted(state, event);
      return;
    case "set_range":
      reduceSetRange(state, event);
      return;
    case "probe":
      reduceProbe(state, event);
      return;
    case "found":
      reduceFound(state, event);
      return;
    case "not_found":
      reduceNotFound(state, event);
      return;
    case "enqueue":
      reduceEnqueue(state, event);
      return;
    case "dequeue":
      reduceDequeue(state, event);
      return;
    case "visit":
      reduceVisit(state, event);
      return;
    case "discover":
      reduceDiscover(state, event);
      return;
    case "checkpoint":
      reduceCheckpoint(state, event);
      return;
    case "call":
      reduceCall(state, event);
      return;
    case "return":
      reduceReturn(state, event);
      return;
    case "alloc":
      reduceAlloc(state, event);
      return;
    case "set_next":
      reduceSetNext(state, event);
      return;
    case "set_head":
      reduceSetHead(state, event);
      return;
    case "read_next":
      reduceReadNext(state, event);
      return;
    case "read_value":
      reduceReadValue(state, event);
      return;
    case "push":
      reducePush(state, event);
      return;
    case "pop":
      reducePop(state, event);
      return;
    default: {
      const unreachable: never = event.type;
      fail(
        "unknown_event",
        event.seq,
        `unknown event type ${String(unreachable)}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Reducer plug-in registry (packs)

const registeredReducers = new Map<EventType, EventReducer>();
let registryRevision = 0;

/**
 * Register a pack reducer for an event type. It takes precedence over the
 * built-in reducer. Returns a disposer that removes it (used by tests).
 */
export function registerReducer(
  type: EventType,
  reducer: EventReducer,
): () => void {
  registeredReducers.set(type, reducer);
  registryRevision += 1;
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    if (registeredReducers.get(type) === reducer) {
      registeredReducers.delete(type);
      registryRevision += 1;
    }
  };
}

export function registeredReducer(
  type: EventType,
): EventReducer | undefined {
  return registeredReducers.get(type);
}

/** Remove every registered pack reducer. Intended for test isolation. */
export function clearRegisteredReducers(): void {
  registeredReducers.clear();
  registryRevision += 1;
}

/** Monotonic revision used by cached replay (snapshot) to detect changes. */
export function reducerRegistryRevision(): number {
  return registryRevision;
}

/**
 * Apply one event to a state and return a new state. The input state is never
 * mutated. An explicit `reducers` map (for example a pack's) overrides both the
 * registry and the built-in reducer for that event type.
 */
export function applyEvent(
  state: State,
  event: TraceEvent,
  reducers?: ReducerMap,
): State {
  const reducer = reducers?.[event.type] ?? registeredReducers.get(event.type);
  if (reducer !== undefined) {
    const next = reducer(cloneState(state), event);
    if (next === null || typeof next !== "object" || Array.isArray(next)) {
      fail(
        "invalid_transition",
        event.seq,
        `reducer for ${event.type} returned a non-object state`,
        { actual: next },
      );
    }
    return next;
  }
  const next = cloneState(state);
  reduceCore(next, event);
  return next;
}

/**
 * Replay a trace from an initial state. Returns `events.length + 1` frames:
 * frame 0 is the initial state, frame i + 1 is the state after event i.
 */
export function replayEvents(
  initial: State,
  events: readonly TraceEvent[],
  options?: { reducers?: ReducerMap },
): State[] {
  const frames: State[] = [cloneState(initial)];
  let state = frames[0] as State;
  for (const event of events) {
    state = applyEvent(state, event, options?.reducers);
    frames.push(state);
  }
  return frames;
}
