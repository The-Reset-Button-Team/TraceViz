/**
 * Core TraceScript builtins and the bridge to Topic Pack builtins.
 *
 * Contract: every builtin is a pure `compute(state, args)` that returns an
 * event payload plus a return value; it never mutates state. The interpreter
 * emits exactly one event for each builtin that declares an event type and
 * then advances the world through the matching reducer (pack reducer first,
 * core transition second). `neighbors(v)` is the one pure query: the event
 * catalogue has no "neighbors" type, and edge evidence is emitted by
 * `discover(a, b)`.
 *
 * Pack builtins are loaded from `src/packs/registry` through
 * `allPackBuiltins()`; nothing here hard-codes a pack.
 */

import type { BuiltinSpec, Reducer } from "../packs/types";
import { allPackBuiltins } from "../packs/registry";
import type { EventType, State, TraceEvent } from "../vta/types";
import { LangError } from "./errors";
import {
  isInteger,
  isNodeRef,
  nodeRef,
  payloadValue,
  toRuntimeValue,
  type Value,
} from "./values";

export type RuntimeBuiltinResult = {
  readonly payload: Record<string, unknown>;
  readonly returnValue: Value;
};

export type RuntimeBuiltin = {
  readonly name: string;
  readonly arity: number;
  /** null means a pure query: no event is emitted. */
  readonly eventType: EventType | null;
  readonly compute: (
    state: State,
    args: readonly Value[],
  ) => RuntimeBuiltinResult;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function intArg(args: readonly Value[], index: number, label: string): number {
  const value = args[index];
  if (!isInteger(value)) {
    throw new LangError("type_error", `${label} must be an integer.`);
  }
  return value;
}

function numberAt(array: readonly unknown[], index: number, what: string): number {
  const value = array[index];
  if (!isInteger(value)) {
    throw new LangError(
      "invalid_index",
      `${what}[${String(index)}] is not an integer (or is outside the array).`,
    );
  }
  return value;
}

type ArrayFieldKey = "array" | "arr";

/**
 * Packs and vta-core use `array`; the interpreter's fallback world uses `arr`.
 * Reads accept either. Transitions write back to whichever key is present and
 * default to the canonical `array` name.
 */
function arrayFieldOf(state: State): {
  key: ArrayFieldKey;
  values: readonly unknown[];
} {
  const canonical = state["array"];
  if (Array.isArray(canonical)) {
    return { key: "array", values: canonical as readonly unknown[] };
  }
  const legacy = state["arr"];
  if (Array.isArray(legacy)) {
    return { key: "arr", values: legacy as readonly unknown[] };
  }
  throw new LangError(
    "type_error",
    "This builtin needs an array at state.array (or state.arr).",
  );
}

function arrayKeyOf(state: State): ArrayFieldKey | null {
  if (Array.isArray(state["array"])) {
    return "array";
  }
  if (Array.isArray(state["arr"])) {
    return "arr";
  }
  return null;
}

function stateArray(state: State): readonly unknown[] {
  return arrayFieldOf(state).values;
}

function stateTarget(state: State): number {
  const target = state["target"];
  if (!isInteger(target)) {
    throw new LangError(
      "type_error",
      "This builtin needs an integer target at state.target.",
    );
  }
  return target;
}

/** Turn a node argument into the id used in event payloads and state. */
export function nodeId(value: Value | undefined, label: string): string | number {
  if (isNodeRef(value)) {
    return value.__node;
  }
  if (isInteger(value)) {
    return value;
  }
  throw new LangError("type_error", `${label} must be a node reference.`);
}

function idString(value: unknown): string | null {
  if (isNodeRef(value)) {
    return value.__node;
  }
  if (typeof value === "string") {
    return value;
  }
  if (isInteger(value)) {
    return String(value);
  }
  return null;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: string[] = [];
  for (const item of value) {
    const id = idString(item);
    if (id !== null) {
      out.push(id);
    }
  }
  return out;
}

/** Canonical graph state uses `queue`; the fallback world uses `queues.q`. */
function queueValues(state: State): readonly unknown[] {
  const canonical = state["queue"];
  if (Array.isArray(canonical)) {
    return canonical as readonly unknown[];
  }
  const queues = state["queues"];
  if (isRecord(queues)) {
    const queue = queues["q"];
    if (Array.isArray(queue)) {
      return queue as readonly unknown[];
    }
  }
  return [];
}

type Adjacency = Record<string, string[]>;

function normalizeAdjacency(raw: Record<string, unknown>): Adjacency {
  const out: Adjacency = {};
  for (const [key, list] of Object.entries(raw)) {
    out[key] = stringList(list);
  }
  return out;
}

/** Edges appear as `[from, to]` pairs or `{ source, target }` objects. */
function edgePair(edge: unknown): [string, string] | null {
  if (Array.isArray(edge) && edge.length >= 2) {
    const from = idString(edge[0]);
    const to = idString(edge[1]);
    return from !== null && to !== null ? [from, to] : null;
  }
  if (isRecord(edge)) {
    const from = idString(edge["source"]);
    const to = idString(edge["target"]);
    return from !== null && to !== null ? [from, to] : null;
  }
  return null;
}

function buildAdjacency(nodes: unknown, edges: unknown): Adjacency {
  const out: Adjacency = {};
  if (Array.isArray(nodes)) {
    for (const node of nodes) {
      const id = idString(node);
      if (id !== null) {
        out[id] = [];
      }
    }
  }
  if (Array.isArray(edges)) {
    for (const edge of edges) {
      const pair = edgePair(edge);
      if (pair === null) {
        continue;
      }
      const list = out[pair[0]] ?? [];
      list.push(pair[1]);
      out[pair[0]] = list;
    }
  }
  return out;
}

function adjacencyOf(state: State): Adjacency {
  const graph = state["graph"];
  if (isRecord(graph)) {
    if (isRecord(graph["adjacency"])) {
      return normalizeAdjacency(graph["adjacency"]);
    }
    return buildAdjacency(graph["nodes"], graph["edges"]);
  }
  if (isRecord(state["adjacency"])) {
    return normalizeAdjacency(state["adjacency"]);
  }
  if (Array.isArray(state["nodes"]) || Array.isArray(state["edges"])) {
    return buildAdjacency(state["nodes"], state["edges"]);
  }
  throw new LangError(
    "type_error",
    "neighbors(v) needs graph data (state.graph, state.adjacency, or state.nodes/state.edges).",
  );
}

function seenIds(state: State): Set<string> {
  const seen = new Set<string>();
  for (const id of stringList(state["visited"])) {
    seen.add(id);
  }
  for (const id of stringList(state["discovered"])) {
    seen.add(id);
  }
  for (const id of stringList(queueValues(state))) {
    seen.add(id);
  }
  for (const id of stringList(state["stack"])) {
    seen.add(id);
  }
  // The seed node is always considered already discovered.
  const start = idString(state["start"]);
  if (start !== null) {
    seen.add(start);
  }
  const graph = state["graph"];
  if (isRecord(graph)) {
    const graphStart = idString(graph["start"]);
    if (graphStart !== null) {
      seen.add(graphStart);
    }
  }
  return seen;
}

// ------------------------------------------------------------------ builtins

export const coreBuiltins: readonly RuntimeBuiltin[] = [
  {
    name: "compare",
    arity: 2,
    eventType: "compare",
    compute(state, args) {
      const i = intArg(args, 0, "compare(i, j): i");
      const j = intArg(args, 1, "compare(i, j): j");
      const array = stateArray(state);
      const left = numberAt(array, i, "arr");
      const right = numberAt(array, j, "arr");
      const result = sign(left - right);
      return { payload: { i, j, left, right, result }, returnValue: result };
    },
  },
  {
    name: "swap",
    arity: 2,
    eventType: "swap",
    compute(state, args) {
      const i = intArg(args, 0, "swap(i, j): i");
      const j = intArg(args, 1, "swap(i, j): j");
      const array = stateArray(state);
      const left = numberAt(array, i, "arr");
      const right = numberAt(array, j, "arr");
      return {
        payload: { i, j, before: [left, right], after: [right, left] },
        returnValue: null,
      };
    },
  },
  {
    name: "read",
    arity: 1,
    eventType: "read",
    compute(state, args) {
      const index = intArg(args, 0, "read(i): i");
      const array = stateArray(state);
      const value = array[index];
      if (value === undefined) {
        throw new LangError(
          "invalid_index",
          `read(${String(index)}) is outside the array.`,
        );
      }
      return {
        payload: { index, value },
        returnValue: toRuntimeValue(value, "read(i)"),
      };
    },
  },
  {
    name: "write",
    arity: 2,
    eventType: "write",
    compute(state, args) {
      const index = intArg(args, 0, "write(i, v): i");
      const newValue = intArg(args, 1, "write(i, v): v");
      const array = stateArray(state);
      const oldValue = array[index];
      if (oldValue === undefined) {
        throw new LangError(
          "invalid_index",
          `write(${String(index)}, ...) is outside the array.`,
        );
      }
      return {
        payload: { index, old_value: oldValue, new_value: newValue },
        returnValue: null,
      };
    },
  },
  {
    name: "mark_sorted",
    arity: 1,
    eventType: "mark_sorted",
    compute(_state, args) {
      const index = intArg(args, 0, "mark_sorted(i): i");
      return { payload: { index }, returnValue: null };
    },
  },
  {
    name: "set_range",
    arity: 2,
    eventType: "set_range",
    compute(_state, args) {
      const low = intArg(args, 0, "set_range(l, h): l");
      const high = intArg(args, 1, "set_range(l, h): h");
      return { payload: { low, high }, returnValue: null };
    },
  },
  {
    name: "probe",
    arity: 1,
    eventType: "probe",
    compute(state, args) {
      const mid = intArg(args, 0, "probe(mid): mid");
      const array = stateArray(state);
      const value = numberAt(array, mid, "arr");
      const target = stateTarget(state);
      const result = sign(value - target);
      return {
        payload: { mid, value, target, result },
        returnValue: result,
      };
    },
  },
  {
    name: "found",
    arity: 1,
    eventType: "found",
    compute(_state, args) {
      const index = intArg(args, 0, "found(i): i");
      return { payload: { index }, returnValue: null };
    },
  },
  {
    name: "not_found",
    arity: 0,
    eventType: "not_found",
    compute() {
      return { payload: {}, returnValue: null };
    },
  },
  {
    // Pure query: no event type exists for it. discover(a, b) carries edge
    // evidence instead. Returns neighbours that have not been seen yet, which
    // lets a learner write a breadth-first walk without a set type.
    name: "neighbors",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const id = idString(args[0]);
      if (id === null) {
        throw new LangError(
          "type_error",
          "neighbors(v): v must be a node reference.",
        );
      }
      const adjacency = adjacencyOf(state);
      const seen = seenIds(state);
      const list = adjacency[id] ?? [];
      const out: Value[] = [];
      for (const neighbour of list) {
        if (!seen.has(neighbour)) {
          out.push(nodeRef(neighbour));
        }
      }
      return { payload: {}, returnValue: out };
    },
  },
  {
    name: "enqueue",
    arity: 1,
    eventType: "enqueue",
    compute(_state, args) {
      const id = nodeId(args[0], "enqueue(v): v");
      return { payload: { node: id }, returnValue: null };
    },
  },
  {
    name: "dequeue",
    arity: 0,
    eventType: "dequeue",
    compute(state) {
      const queue = queueValues(state);
      const head = queue[0];
      if (head === undefined) {
        // Graph programs drain with `while v != null`; an empty dequeue is the
        // termination signal, not an error.
        return { payload: { node: null }, returnValue: null };
      }
      const value = toRuntimeValue(head, "dequeue()");
      return { payload: { node: payloadValue(value) }, returnValue: value };
    },
  },
  {
    name: "visit",
    arity: 1,
    eventType: "visit",
    compute(_state, args) {
      const id = nodeId(args[0], "visit(v): v");
      return { payload: { node: id }, returnValue: null };
    },
  },
  {
    name: "discover",
    arity: 2,
    eventType: "discover",
    compute(state, args) {
      const from = nodeId(args[0], "discover(a, b): a");
      const to = nodeId(args[1], "discover(a, b): b");
      const targets = adjacencyOf(state)[String(from)] ?? [];
      // Pack graph programs gate enqueueing on this boolean: true only for an
      // edge to a node that has not been seen yet.
      const fresh = targets.includes(String(to)) && !seenIds(state).has(String(to));
      return { payload: { from, to, result: fresh }, returnValue: fresh };
    },
  },
];

// ------------------------------------------------------- pack builtin loading

function adaptPackBuiltin(spec: BuiltinSpec): RuntimeBuiltin {
  return {
    name: spec.name,
    arity: spec.arity,
    eventType: spec.eventType,
    compute(state, args) {
      // Pack builtins speak plain JSON: node refs arrive as ids, not objects.
      const nativeArgs = args.map((arg) => payloadValue(arg));
      const result = spec.compute(state, nativeArgs);
      const payload = isRecord(result.payload) ? result.payload : {};
      const returnValue = toRuntimeValue(
        result.returnValue,
        `builtin '${spec.name}'`,
      );
      return { payload, returnValue };
    },
  };
}

export type BuiltinOverrides = {
  readonly builtins?: readonly BuiltinSpec[];
};

/**
 * Core names win over pack names: packs may add linked-list / stack / queue
 * builtins, but the array and graph vocabulary stays consistent across packs.
 * Explicit `options.builtins` override everything (a pack run should pass its
 * own builtin list, which is what lets stack/queue use `{value}` payloads).
 */
export function resolveBuiltins(
  options?: BuiltinOverrides,
): ReadonlyMap<string, RuntimeBuiltin> {
  const map = new Map<string, RuntimeBuiltin>();
  for (const builtin of coreBuiltins) {
    map.set(builtin.name, builtin);
  }
  for (const spec of allPackBuiltins()) {
    if (!map.has(spec.name)) {
      map.set(spec.name, adaptPackBuiltin(spec));
    }
  }
  for (const spec of options?.builtins ?? []) {
    map.set(spec.name, adaptPackBuiltin(spec));
  }
  return map;
}

export type ReducerOverrides = {
  readonly reducers?: Partial<Record<EventType, Reducer>>;
};

/**
 * Pack reducers are opt-in: by default the interpreter advances its live world
 * with `applyCoreEvent`. A pack run passes `options.reducers` so its state
 * shape (whose reducers are the replay truth) is what the world follows.
 */
export function resolveReducers(
  options?: ReducerOverrides,
): Partial<Record<EventType, Reducer>> {
  const map: Partial<Record<EventType, Reducer>> = {};
  for (const [type, reducer] of Object.entries(options?.reducers ?? {})) {
    if (reducer !== undefined) {
      map[type as EventType] = reducer;
    }
  }
  return map;
}

// -------------------------------------------------------- core state updates

function arrayOf(state: State): number[] {
  const key = arrayKeyOf(state);
  if (key === null) {
    return [];
  }
  const array = key === "array" ? state["array"] : state["arr"];
  return Array.isArray(array) ? array.map((item) => Number(item)) : [];
}

function writeArray(state: State, key: ArrayFieldKey, values: number[]): State {
  return key === "array"
    ? { ...state, array: values }
    : { ...state, arr: values };
}

function payloadInt(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key];
  return isInteger(value) ? value : null;
}

function payloadId(payload: Record<string, unknown>, key: string): string | null {
  return idString(payload[key]);
}

function appendUnique(list: unknown, id: string | null): string[] {
  const out = stringList(list);
  if (id !== null && !out.includes(id)) {
    out.push(id);
  }
  return out;
}

/**
 * Core fallback transitions. Used when no pack reducer is registered (the
 * default), so the interpreter's live world stays consistent for subsequent
 * builtins. Reads and writes accept the canonical `array`/`queue` state names
 * used by vta-core and the packs, and the legacy `arr`/`queues` names used by
 * the fallback world. Always returns a new object; never mutates its input.
 */
export function applyCoreEvent(state: State, event: TraceEvent): State {
  const payload = event.payload;
  const key = arrayKeyOf(state);
  switch (event.type) {
    case "swap": {
      const i = payloadInt(payload, "i");
      const j = payloadInt(payload, "j");
      if (i === null || j === null || key === null) {
        return state;
      }
      const array = arrayOf(state);
      const left = array[i];
      const right = array[j];
      if (left === undefined || right === undefined) {
        return state;
      }
      array[i] = right;
      array[j] = left;
      return writeArray(state, key, array);
    }
    case "write": {
      const index = payloadInt(payload, "index");
      const value = payloadInt(payload, "new_value");
      if (index === null || value === null || key === null) {
        return state;
      }
      const array = arrayOf(state);
      if (index < 0 || index >= array.length) {
        return state;
      }
      array[index] = value;
      return writeArray(state, key, array);
    }
    case "mark_sorted": {
      const index = payloadInt(payload, "index");
      if (index === null) {
        return state;
      }
      if (key === "array") {
        // Canonical replay stores unique indices in `sorted`.
        const current = state["sorted"];
        const sorted = Array.isArray(current) ? current.map((item) => Number(item)) : [];
        if (sorted.includes(index)) {
          return state;
        }
        return { ...state, sorted: [...sorted, index] };
      }
      const current = state["sorted"];
      const sorted: unknown[] = Array.isArray(current) ? [...current] : [];
      sorted[index] = true;
      return { ...state, sorted };
    }
    case "set_range": {
      const low = payloadInt(payload, "low");
      const high = payloadInt(payload, "high");
      if (low === null || high === null) {
        return state;
      }
      return key === "array"
        ? { ...state, low, high }
        : { ...state, range: { low, high } };
    }
    case "found": {
      const index = payloadInt(payload, "index");
      if (index === null) {
        return state;
      }
      return key === "array"
        ? { ...state, found: index }
        : { ...state, result: { found: true, index } };
    }
    case "not_found":
      return key === "array"
        ? { ...state, found: null }
        : { ...state, result: { found: false } };
    case "enqueue": {
      const id = payloadId(payload, "node");
      const nodeValue = payload["node"];
      const queue = queueValues(state);
      const queues = state["queues"];
      const legacyQueue =
        !Array.isArray(state["queue"]) && isRecord(queues) ? queues : null;
      const discovered = appendUnique(state["discovered"], id);
      if (legacyQueue !== null) {
        return {
          ...state,
          queues: { ...legacyQueue, q: [...queue, nodeValue] },
          discovered,
        };
      }
      return { ...state, queue: [...queue, nodeValue], discovered };
    }
    case "dequeue": {
      const queue = queueValues(state);
      if (queue.length === 0) {
        return state;
      }
      const queues = state["queues"];
      const legacyQueue =
        !Array.isArray(state["queue"]) && isRecord(queues) ? queues : null;
      if (legacyQueue !== null) {
        return {
          ...state,
          queues: { ...legacyQueue, q: queue.slice(1) },
        };
      }
      return { ...state, queue: queue.slice(1) };
    }
    case "visit": {
      const id = payloadId(payload, "node");
      const visited = appendUnique(state["visited"], id);
      return {
        ...state,
        visited,
        discovered: appendUnique(state["discovered"], id),
      };
    }
    case "discover": {
      const id = payloadId(payload, "to");
      return { ...state, discovered: appendUnique(state["discovered"], id) };
    }
    default:
      return state;
  }
}
