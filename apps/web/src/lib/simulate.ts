import type {
  ContainerValue,
  Scalar,
  TraceEvent,
  TraceState,
} from "@traceviz/core";

export function buildCompare(
  state: TraceState,
  i: number,
  j: number,
): TraceEvent | null {
  const arr = state.array;
  if (!arr || i < 0 || j < 0 || i >= arr.length || j >= arr.length) {
    return null;
  }
  const left = arr[i];
  const right = arr[j];
  if (left === undefined || right === undefined) {
    return null;
  }
  return {
    seq: 0,
    line: 1,
    type: "compare",
    payload: { i, j, left, right },
  };
}

export function buildSwap(
  state: TraceState,
  i: number,
  j: number,
): TraceEvent | null {
  const arr = state.array;
  if (!arr || i < 0 || j < 0 || i >= arr.length || j >= arr.length) {
    return null;
  }
  const vi = arr[i];
  const vj = arr[j];
  if (vi === undefined || vj === undefined) {
    return null;
  }
  return {
    seq: 0,
    line: 1,
    type: "swap",
    payload: {
      i,
      j,
      before: [vi, vj],
      after: [vj, vi],
    },
  };
}

export function buildWrite(
  state: TraceState,
  index: number,
  newValue: number,
): TraceEvent | null {
  const arr = state.array;
  if (!arr || index < 0 || index >= arr.length) {
    return null;
  }
  const oldValue = arr[index];
  if (oldValue === undefined) {
    return null;
  }
  return {
    seq: 0,
    line: 1,
    type: "write",
    payload: { index, oldValue, newValue },
  };
}

export function buildProbe(
  state: TraceState,
  index: number,
): TraceEvent | null {
  const arr = state.array;
  if (!arr || index < 0 || index >= arr.length) {
    return null;
  }
  const left = arr[index];
  const target =
    state.target ??
    (typeof state.vars?.["target"] === "number"
      ? state.vars["target"]
      : undefined);
  if (left === undefined || target === undefined) {
    return null;
  }
  return {
    seq: 0,
    line: 1,
    type: "compare",
    payload: { i: index, left, right: target },
  };
}

export function buildSetVar(
  state: TraceState,
  name: string,
  after: Scalar,
): TraceEvent {
  const before = state.vars?.[name] ?? null;
  return {
    seq: 0,
    line: 1,
    type: "set_var",
    payload: { name, before, after },
  };
}

export function buildVisit(nodeId: string): TraceEvent {
  return {
    seq: 0,
    line: 1,
    type: "visit_node",
    payload: { nodeId },
  };
}

export function buildEnqueue(
  queueId: string,
  value: ContainerValue,
): TraceEvent {
  return {
    seq: 0,
    line: 1,
    type: "enqueue",
    payload: { queueId, value },
  };
}

export function buildDequeue(
  state: TraceState,
  queueId: string,
): TraceEvent | null {
  const q = state.queues?.[queueId];
  if (!q || q.length === 0) {
    return null;
  }
  const value = q[0];
  if (value === undefined) {
    return null;
  }
  return {
    seq: 0,
    line: 1,
    type: "dequeue",
    payload: { queueId, value },
  };
}

export function buildPush(
  stackId: string,
  value: ContainerValue,
): TraceEvent {
  return {
    seq: 0,
    line: 1,
    type: "push",
    payload: { stackId, value },
  };
}

export function buildPop(
  state: TraceState,
  stackId: string,
): TraceEvent | null {
  const s = state.stacks?.[stackId];
  if (!s || s.length === 0) {
    return null;
  }
  const value = s[s.length - 1];
  if (value === undefined) {
    return null;
  }
  return {
    seq: 0,
    line: 1,
    type: "pop",
    payload: { stackId, value },
  };
}

export function firstContainerId(
  containers: Record<string, ContainerValue[]> | undefined,
): string | undefined {
  if (!containers) {
    return undefined;
  }
  return Object.keys(containers)[0];
}

export function parseScalar(raw: string): Scalar {
  const trimmed = raw.trim();
  if (trimmed === "null") {
    return null;
  }
  if (trimmed === "true") {
    return true;
  }
  if (trimmed === "false") {
    return false;
  }
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

export function parseContainerValue(raw: string): ContainerValue {
  const trimmed = raw.trim();
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}
