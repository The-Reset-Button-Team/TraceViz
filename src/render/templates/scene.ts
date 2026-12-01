import type { State, TraceEvent } from "../../vta/types";
import type { PrimitiveState } from "../primitives/types";
import { highlightFor } from "../recipes";
import type {
  ArrayItemView,
  ArrayPointerView,
  ArrayScene,
  CellValue,
  GraphEdgeView,
  GraphNodeView,
  GraphScene,
  LinkedListNodeView,
  LinkedListScene,
  SceneView,
  StackQueueItemView,
  StackQueueScene,
  TemplateKind,
} from "./types";

/**
 * Adapter from the replay `State` (a plain JSON object whose fields packs
 * define) to the normalised scene models above.
 *
 * This is a *view* adapter: it reads fields only and never simulates the
 * algorithm. The field conventions are documented in docs/HANDOFF.md so
 * pack-author can align state keys. Unknown shapes degrade to an empty scene
 * rather than guessing.
 */

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function toCell(value: unknown): CellValue {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number" || typeof value === "string") {
    return value;
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  return String(value);
}

function firstArray(state: State, keys: readonly string[]): readonly unknown[] {
  for (const key of keys) {
    const value = state[key];
    if (Array.isArray(value)) {
      return value;
    }
  }
  return [];
}

function numberArray(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry) => {
    const n = readNumber(entry);
    return n === undefined ? [] : [n];
  });
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry) => {
    const s = readString(entry);
    return s === undefined ? [] : [s];
  });
}

function indicesOf(value: unknown): number[] {
  const index = readNumber(value);
  return index === undefined ? [] : [index];
}

/**
 * Operand indices carried by the current event. This reads trace payload only:
 * it is a fallback until packs populate `state.active`, never a simulation.
 */
function eventOperandIndices(event: TraceEvent | undefined): number[] {
  if (event === undefined) {
    return [];
  }
  const payload = event.payload;
  switch (event.type) {
    case "compare":
    case "swap":
      return [...indicesOf(payload["i"]), ...indicesOf(payload["j"])];
    case "read":
    case "write":
    case "probe":
      return indicesOf(payload["index"] ?? payload["mid"]);
    case "found":
      return indicesOf(payload["index"]);
    default:
      return [];
  }
}

/**
 * The indices the current compare/swap/write touches. Packs publish these as
 * `active` (and optionally `operands`); the event payload is a read-only
 * fallback so operands stay visible before every pack adopts the field.
 */
function activeIndices(state: State, event: TraceEvent | undefined): number[] {
  const declared = numberArray(state["active"] ?? state["operands"]);
  const indices = declared.length > 0 ? declared : eventOperandIndices(event);
  return [...new Set(indices)];
}

export function arraySceneFromState(
  state: State,
  event?: TraceEvent | undefined,
): ArrayScene {
  const raw = firstArray(state, ["arr", "array", "values", "data", "items"]);
  const sorted = new Set(
    numberArray(state["sorted"] ?? state["sorted_indices"] ?? state["marked"]),
  );
  const active = new Set(activeIndices(state, event));
  const highlight = highlightFor(event?.type);

  const items: ArrayItemView[] = raw.map((value, index) => ({
    index,
    value: toCell(value),
    state: active.has(index)
      ? highlight.state
      : sorted.has(index)
        ? "sorted"
        : "idle",
  }));

  const pointers: ArrayPointerView[] = [];
  const named = new Set<number>();
  for (const key of ["i", "j", "lo", "hi", "mid", "left", "right", "target"]) {
    const index = readNumber(state[key]);
    if (index !== undefined && index >= 0 && index < items.length) {
      pointers.push({ id: `ptr:${key}`, label: key, index, state: "active" });
      named.add(index);
    }
  }
  const activeList = [...active];
  // Compare/swap operands are `compare(i, j)` in the contract; short i/j
  // labels stay readable when the two cells are adjacent. Single operands keep
  // the event's word, and an unknown multi-operand event degrades to "op".
  const operandLabels =
    event !== undefined && (event.type === "compare" || event.type === "swap")
      ? ["i", "j"]
      : [];
  activeList.forEach((index, position) => {
    if (index < 0 || index >= items.length || named.has(index)) {
      return;
    }
    const label =
      operandLabels[position] ??
      (activeList.length > 1 ? "op" : highlight.label);
    pointers.push({
      id: `ptr:active:${index}`,
      label,
      index,
      state: highlight.state,
    });
  });

  return { kind: "ArrayRow", items, pointers };
}

function readNextMap(value: unknown): Record<string, string | null> {
  const map: Record<string, string | null> = {};
  if (!isRecord(value)) {
    return map;
  }
  for (const [key, entry] of Object.entries(value)) {
    map[key] = entry === null ? null : (readString(entry) ?? null);
  }
  return map;
}

function integerId(entry: RecordValue, fallback: number): string {
  return readString(entry["id"]) ?? String(fallback);
}

export function linkedListSceneFromState(state: State): LinkedListScene {
  const head = readString(state["head"]) ?? null;
  const nextFromState = readNextMap(state["next"]);
  const raw = state["nodes"];
  const nodes: LinkedListNodeView[] = [];

  if (Array.isArray(raw)) {
    raw.forEach((entry, index) => {
      if (isRecord(entry)) {
        const id = integerId(entry, index);
        const rawNext = entry["next"];
        const next =
          rawNext === null
            ? null
            : (readString(rawNext) ?? nextFromState[id] ?? null);
        nodes.push({
          id,
          value: toCell(entry["value"]),
          next,
          unreachable: false,
          state: "idle",
        });
        return;
      }
      const id = String(index);
      nodes.push({
        id,
        value: toCell(entry),
        next: nextFromState[id] ?? null,
        unreachable: false,
        state: "idle",
      });
    });
  } else if (isRecord(raw)) {
    for (const [id, entry] of Object.entries(raw)) {
      const rawNext = isRecord(entry) ? entry["next"] : undefined;
      const next =
        rawNext === null
          ? null
          : (readString(rawNext) ?? nextFromState[id] ?? null);
      nodes.push({
        id,
        value: toCell(isRecord(entry) ? entry["value"] : entry),
        next,
        unreachable: false,
        state: "idle",
      });
    }
  }

  const reachable = reachableIds(head, nodes);
  return {
    kind: "LinkedList",
    head,
    nodes: nodes.map((node) => ({
      ...node,
      unreachable: !reachable.has(node.id),
    })),
  };
}

/** Reachability from `head` following emitted `next` links. A cycle stops. */
function reachableIds(
  head: string | null,
  nodes: readonly LinkedListNodeView[],
): Set<string> {
  const byId = new Map(nodes.map((node) => [node.id, node] as const));
  const seen = new Set<string>();
  let cursor = head;
  while (cursor !== null && !seen.has(cursor)) {
    seen.add(cursor);
    const node = byId.get(cursor);
    if (node === undefined) {
      break;
    }
    cursor = node.next;
  }
  return seen;
}

function queueItems(raw: readonly unknown[]): StackQueueItemView[] {
  return raw.map((entry, index) => {
    if (isRecord(entry)) {
      return {
        id: integerId(entry, index),
        value: toCell(entry["value"]),
        state: "idle" as PrimitiveState,
      };
    }
    return {
      id: `item:${index}`,
      value: toCell(entry),
      state: "idle" as PrimitiveState,
    };
  });
}

export function stackQueueSceneFromState(state: State): StackQueueScene {
  const queueRaw = state["queue"];
  const stackRaw = state["stack"];
  const queue = Array.isArray(queueRaw) ? queueRaw : undefined;
  const stack = Array.isArray(stackRaw) ? stackRaw : undefined;
  const declaredMode = readString(state["mode"]) === "queue" ? "queue" : "stack";

  // Prefer whichever container actually holds items. A declared-but-empty
  // `queue` must not mask a populated `stack` (and vice versa).
  if (queue !== undefined && queue.length > 0) {
    return { kind: "StackQueue", mode: "queue", items: queueItems(queue) };
  }
  if (stack !== undefined && stack.length > 0) {
    return { kind: "StackQueue", mode: "stack", items: queueItems(stack) };
  }
  const fallback = firstArray(state, ["items", "values", "data"]);
  if (fallback.length > 0) {
    return { kind: "StackQueue", mode: declaredMode, items: queueItems(fallback) };
  }
  const mode =
    queue !== undefined && stack === undefined
      ? "queue"
      : stack !== undefined && queue === undefined
        ? "stack"
        : declaredMode;
  return { kind: "StackQueue", mode, items: [] };
}

function graphNodeIds(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.flatMap((entry, index) => {
      if (isRecord(entry)) {
        return [integerId(entry, index)];
      }
      const value = readString(entry);
      return value === undefined ? [String(index)] : [value];
    });
  }
  if (isRecord(raw)) {
    return Object.keys(raw);
  }
  return [];
}

function graphEdges(raw: unknown): GraphEdgeView[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): GraphEdgeView[] => {
    if (Array.isArray(entry) && entry.length >= 2) {
      const from = readString(entry[0]);
      const to = readString(entry[1]);
      return from !== undefined && to !== undefined
        ? [{ from, to, state: "idle" }]
        : [];
    }
    if (isRecord(entry)) {
      const from = readString(entry["from"] ?? entry["source"]);
      const to = readString(entry["to"] ?? entry["target"]);
      return from !== undefined && to !== undefined
        ? [{ from, to, state: "idle" }]
        : [];
    }
    return [];
  });
}

export function graphSceneFromState(state: State): GraphScene {
  const ids = graphNodeIds(state["nodes"]);
  const visited = new Set(stringArray(state["visited"]));
  const current = readString(state["current"]) ?? readString(state["active"]);
  const nodes: GraphNodeView[] = ids.map((id) => ({
    id,
    label: id,
    state: current === id ? "active" : visited.has(id) ? "visit" : "idle",
  }));
  return { kind: "Graph", nodes, edges: graphEdges(state["edges"]) };
}

export function sceneFromState(
  template: TemplateKind,
  state: State,
  event?: TraceEvent | undefined,
): SceneView {
  switch (template) {
    case "ArrayRow":
      return arraySceneFromState(state, event);
    case "LinkedList":
      return linkedListSceneFromState(state);
    case "StackQueue":
      return stackQueueSceneFromState(state);
    case "Graph":
      return graphSceneFromState(state);
  }
}

export function sceneCount(scene: SceneView): number {
  switch (scene.kind) {
    case "ArrayRow":
      return scene.items.length;
    case "LinkedList":
      return scene.nodes.length;
    case "StackQueue":
      return scene.items.length;
    case "Graph":
      return scene.nodes.length;
  }
}
