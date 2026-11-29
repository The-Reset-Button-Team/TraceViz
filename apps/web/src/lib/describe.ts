import type { TraceEvent, TraceState } from "@traceviz/core";

export function describeEvent(event: TraceEvent | undefined): string {
  if (!event) {
    return "No event";
  }
  switch (event.type) {
    case "compare":
      return event.payload.j !== undefined
        ? `Compare [${String(event.payload.i)}] (${String(event.payload.left)}) vs [${String(event.payload.j)}] (${String(event.payload.right)})`
        : `Compare [${String(event.payload.i)}] (${String(event.payload.left)}) vs target (${String(event.payload.right)})`;
    case "swap":
      return `Swap [${String(event.payload.i)}] and [${String(event.payload.j)}]`;
    case "write":
      return `Write [${String(event.payload.index)}] = ${String(event.payload.newValue)} (was ${String(event.payload.oldValue)})`;
    case "set_var":
      return `Set ${event.payload.name} = ${String(event.payload.after)}`;
    case "visit_node":
      return `Visit node ${event.payload.nodeId}`;
    case "enqueue":
      return `Enqueue ${String(event.payload.value)} into ${event.payload.queueId}`;
    case "dequeue":
      return `Dequeue ${String(event.payload.value)} from ${event.payload.queueId}`;
    case "push":
      return `Push ${String(event.payload.value)} onto ${event.payload.stackId}`;
    case "pop":
      return `Pop ${String(event.payload.value)} from ${event.payload.stackId}`;
  }
}

export function formatState(state: TraceState | undefined): string {
  if (!state) {
    return "{}";
  }
  return JSON.stringify(state, null, 2);
}

export function activeNode(event: TraceEvent | undefined): string | undefined {
  if (!event) {
    return undefined;
  }
  if (event.type === "visit_node") {
    return event.payload.nodeId;
  }
  if (
    event.type === "enqueue" ||
    event.type === "dequeue" ||
    event.type === "push" ||
    event.type === "pop"
  ) {
    return typeof event.payload.value === "string"
      ? event.payload.value
      : String(event.payload.value);
  }
  return undefined;
}

export function activeContainer(
  event: TraceEvent | undefined,
):
  | { kind: "queue" | "stack"; id: string; value: string | number }
  | undefined {
  if (!event) {
    return undefined;
  }
  if (event.type === "enqueue" || event.type === "dequeue") {
    return {
      kind: "queue",
      id: event.payload.queueId,
      value: event.payload.value,
    };
  }
  if (event.type === "push" || event.type === "pop") {
    return {
      kind: "stack",
      id: event.payload.stackId,
      value: event.payload.value,
    };
  }
  return undefined;
}
