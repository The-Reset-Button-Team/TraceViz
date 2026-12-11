/**
 * OS scheduling runtime.
 *
 * The trace is one event per semantic move: dequeue dispatches, write advances
 * one time unit, visit finishes a process, enqueue returns a preempted process
 * to the ready queue. Arrivals become ready automatically as the clock passes
 * their arrival time, so the learner program only implements the policy.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State, TraceEvent } from "../../vta/types";
import { asInteger, asNumber, argument, signOf, valueAt } from "../util";
import { schedInput } from "./input";

export type ProcState = "new" | "ready" | "running" | "done";

export type SchedProcess = {
  id: number;
  arrival: number;
  burst: number;
  priority: number;
  remaining: number;
  state: ProcState;
};

export type GanttSegment = {
  pid: number;
  start: number;
  end: number;
};

export type SchedState = {
  time: number;
  quantum: number;
  quantumLeft: number;
  processes: SchedProcess[];
  ready: number[];
  current: number | null;
  gantt: GanttSegment[];
  completed: number[];
  lastReleased: number[];
  lastFinished: number | null;
  lastPreempted: number | null;
  lastPicked: number | null;
};

function asSchedState(state: State): SchedState {
  return state as unknown as SchedState;
}

export function initSchedState(input: Input): State {
  const parsed = schedInput(input);
  const state: SchedState = {
    time: 0,
    quantum: parsed.quantum,
    quantumLeft: 0,
    processes: parsed.processes.map((process) => ({
      ...process,
      remaining: process.burst,
      state: "new",
    })),
    ready: [],
    current: null,
    gantt: [],
    completed: [],
    lastReleased: [],
    lastFinished: null,
    lastPreempted: null,
    lastPicked: null,
  };
  releaseArrivals(state);
  return state;
}

function processOf(state: SchedState, pid: number): SchedProcess {
  const process = state.processes.find((candidate) => candidate.id === pid);
  if (process === undefined) {
    throw new Error(`process ${String(pid)} does not exist`);
  }
  return process;
}

function releaseArrivals(state: SchedState): void {
  const released: number[] = [];
  const waiting = state.processes
    .filter((process) => process.state === "new" && process.arrival <= state.time)
    .sort((left, right) => left.arrival - right.arrival || left.id - right.id);
  for (const process of waiting) {
    process.state = "ready";
    if (!state.ready.includes(process.id)) {
      state.ready.push(process.id);
    }
    released.push(process.id);
  }
  state.lastReleased = released;
}

function closeCurrent(state: SchedState): void {
  state.current = null;
  state.quantumLeft = 0;
}

function payloadValue(event: TraceEvent): unknown {
  return event.payload.value !== undefined
    ? event.payload.value
    : event.payload.node;
}

function payloadPid(event: TraceEvent): number {
  return asInteger(payloadValue(event), "payload.value");
}

function payloadPidOrNull(event: TraceEvent): number | null {
  const value = payloadValue(event);
  if (value === null || value === undefined) {
    return null;
  }
  return asInteger(value, "payload.value");
}

function nextArrival(state: SchedState): number | null {
  let next: number | null = null;
  for (const process of state.processes) {
    if (process.state !== "new") {
      continue;
    }
    if (next === null || process.arrival < next) {
      next = process.arrival;
    }
  }
  return next;
}

function priorityReady(state: SchedState): number | null {
  let best: number | null = null;
  let bestPriority = Number.POSITIVE_INFINITY;
  let bestArrival = Number.POSITIVE_INFINITY;
  for (const pid of state.ready) {
    const process = processOf(state, pid);
    if (
      process.priority < bestPriority ||
      (process.priority === bestPriority && process.arrival < bestArrival) ||
      (process.priority === bestPriority &&
        process.arrival === bestArrival &&
        (best === null || pid < best))
    ) {
      best = pid;
      bestPriority = process.priority;
      bestArrival = process.arrival;
    }
  }
  return best;
}

function shortestReady(state: SchedState): number | null {
  let best: number | null = null;
  let bestRemaining = Number.POSITIVE_INFINITY;
  let bestArrival = Number.POSITIVE_INFINITY;
  for (const pid of state.ready) {
    const process = processOf(state, pid);
    if (
      process.remaining < bestRemaining ||
      (process.remaining === bestRemaining && process.arrival < bestArrival) ||
      (process.remaining === bestRemaining &&
        process.arrival === bestArrival &&
        (best === null || pid < best))
    ) {
      best = pid;
      bestRemaining = process.remaining;
      bestArrival = process.arrival;
    }
  }
  return best;
}

export const schedBuiltins: readonly BuiltinSpec[] = [
  {
    name: "ready_at",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const index = asInteger(argument(args, 0, "ready_at"), "ready_at index");
      const current = asSchedState(state);
      return {
        payload: {},
        returnValue: valueAt(current.ready, index, "ready queue"),
      };
    },
  },
  {
    name: "remaining_of",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const pid = asInteger(argument(args, 0, "remaining_of"), "remaining_of pid");
      return {
        payload: {},
        returnValue: processOf(asSchedState(state), pid).remaining,
      };
    },
  },
  {
    name: "compare_ready",
    arity: 2,
    eventType: "probe",
    compute(state, args) {
      const left = asInteger(argument(args, 0, "compare_ready"), "compare_ready left");
      const right = asInteger(argument(args, 1, "compare_ready"), "compare_ready right");
      const current = asSchedState(state);
      const leftRemaining = processOf(current, left).remaining;
      const rightRemaining = processOf(current, right).remaining;
      const result = signOf(leftRemaining, rightRemaining);
      return {
        payload: {
          mid: left,
          value: leftRemaining,
          target: rightRemaining,
          result,
        },
        returnValue: result,
      };
    },
  },
  {
    name: "promote",
    arity: 1,
    eventType: "found",
    compute(_state, args) {
      const pid = asInteger(argument(args, 0, "promote"), "promote pid");
      return { payload: { index: pid }, returnValue: pid };
    },
  },
  {
    name: "count",
    arity: 0,
    eventType: null,
    compute(state) {
      return {
        payload: {},
        returnValue: asSchedState(state).processes.length,
      };
    },
  },
  {
    name: "ready_count",
    arity: 0,
    eventType: null,
    compute(state) {
      return { payload: {}, returnValue: asSchedState(state).ready.length };
    },
  },
  {
    name: "current_pid",
    arity: 0,
    eventType: null,
    compute(state) {
      return { payload: {}, returnValue: asSchedState(state).current };
    },
  },
  {
    name: "done_count",
    arity: 0,
    eventType: null,
    compute(state) {
      return {
        payload: {},
        returnValue: asSchedState(state).completed.length,
      };
    },
  },
  {
    name: "remaining",
    arity: 0,
    eventType: null,
    compute(state) {
      const current = asSchedState(state);
      if (current.current === null) {
        return { payload: {}, returnValue: 0 };
      }
      return {
        payload: {},
        returnValue: processOf(current, current.current).remaining,
      };
    },
  },
  {
    name: "quantum_left",
    arity: 0,
    eventType: null,
    compute(state) {
      return {
        payload: {},
        returnValue: asSchedState(state).quantumLeft,
      };
    },
  },
  {
    name: "idle_to_next",
    arity: 0,
    eventType: "write",
    compute(state) {
      const current = asSchedState(state);
      const next = nextArrival(current);
      const target = next === null ? current.time : Math.max(current.time, next);
      return {
        payload: {
          index: 0,
          old_value: current.time,
          new_value: target,
        },
        returnValue: target,
      };
    },
  },
  {
    name: "dispatch",
    arity: 0,
    eventType: "dequeue",
    compute(state) {
      const current = asSchedState(state);
      const pid = current.ready[0] ?? null;
      return {
        payload: { value: pid },
        returnValue: pid,
      };
    },
  },
  {
    name: "pick_priority",
    arity: 0,
    eventType: "found",
    compute(state) {
      const current = asSchedState(state);
      const pid = priorityReady(current);
      return {
        payload: { index: pid ?? 0 },
        returnValue: pid,
      };
    },
  },
  {
    name: "pick_shortest",
    arity: 0,
    eventType: "found",
    compute(state) {
      const current = asSchedState(state);
      const pid = shortestReady(current);
      return {
        payload: { index: pid ?? 0 },
        returnValue: pid,
      };
    },
  },
  {
    name: "tick",
    arity: 0,
    eventType: "write",
    compute(state) {
      const current = asSchedState(state);
      if (current.current === null) {
        return {
          payload: { index: 0, old_value: current.time, new_value: current.time },
          returnValue: null,
        };
      }
      const process = processOf(current, current.current);
      return {
        payload: {
          index: current.current,
          old_value: process.remaining,
          new_value: process.remaining - 1,
        },
        returnValue: process.remaining - 1,
      };
    },
  },
  {
    name: "finish",
    arity: 0,
    eventType: "visit",
    compute(state) {
      const current = asSchedState(state);
      return {
        payload: { node: current.current ?? 0 },
        returnValue: null,
      };
    },
  },
  {
    name: "preempt",
    arity: 0,
    eventType: "enqueue",
    compute(state) {
      const current = asSchedState(state);
      return {
        payload: { value: current.current ?? 0 },
        returnValue: null,
      };
    },
  },
  {
    name: "process_at",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const index = asInteger(argument(args, 0, "process_at"), "process_at index");
      const process = valueAt(
        asSchedState(state).processes,
        index,
        "processes",
      );
      return { payload: {}, returnValue: process.id };
    },
  },
  {
    name: "arrival_of",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const pid = asInteger(argument(args, 0, "arrival_of"), "arrival_of pid");
      return { payload: {}, returnValue: processOf(asSchedState(state), pid).arrival };
    },
  },
  {
    name: "burst_of",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const pid = asInteger(argument(args, 0, "burst_of"), "burst_of pid");
      return { payload: {}, returnValue: processOf(asSchedState(state), pid).burst };
    },
  },
];

export const schedReducers: Partial<Record<EventType, Reducer>> = {
  enqueue(state, event) {
    const current = asSchedState(state);
    const pid = payloadPid(event);
    const process = processOf(current, pid);
    if (current.current === pid) {
      closeCurrent(current);
      process.state = "ready";
      if (!current.ready.includes(pid)) {
        current.ready.push(pid);
      }
      current.lastPreempted = pid;
      return { ...current };
    }
    if (current.completed.includes(pid) || current.ready.includes(pid)) {
      return { ...current };
    }
    process.state = "ready";
    current.ready.push(pid);
    return { ...current };
  },
  dequeue(state, event) {
    const current = asSchedState(state);
    const pid = payloadPidOrNull(event);
    if (pid === null) {
      return { ...current };
    }
    const head = current.ready[0];
    if (head !== pid) {
      throw new Error(
        `dequeue expected ready head ${String(head)}, got ${String(pid)}`,
      );
    }
    current.ready = current.ready.slice(1);
    const process = processOf(current, pid);
    process.state = "running";
    current.current = pid;
    current.quantumLeft = current.quantum;
    current.gantt.push({ pid, start: current.time, end: current.time });
    return { ...current };
  },
  write(state, event) {
    const current = asSchedState(state);
    const index = asInteger(event.payload.index, "write.index");
    const oldValue = asNumber(event.payload.old_value, "write.old_value");
    const newValue = asNumber(event.payload.new_value, "write.new_value");
    if (index === 0) {
      if (oldValue !== current.time) {
        throw new Error(
          `idle write expected time ${String(current.time)}, got ${String(oldValue)}`,
        );
      }
      current.time = Math.max(current.time, newValue);
      releaseArrivals(current);
      return { ...current };
    }
    if (current.current !== index) {
      throw new Error(`write expects current process ${String(index)}`);
    }
    const process = processOf(current, index);
    if (oldValue !== process.remaining) {
      throw new Error(
        `write expected remaining ${String(process.remaining)}, got ${String(oldValue)}`,
      );
    }
    if (newValue !== oldValue - 1 || newValue < 0) {
      throw new Error("tick must reduce the remaining burst by exactly one");
    }
    process.remaining = newValue;
    current.time += 1;
    if (current.quantumLeft > 0) {
      current.quantumLeft -= 1;
    }
    const segment = current.gantt[current.gantt.length - 1];
    if (segment !== undefined && segment.pid === index) {
      segment.end = current.time;
    }
    releaseArrivals(current);
    return { ...current };
  },
  visit(state, event) {
    const current = asSchedState(state);
    const pid = asInteger(event.payload.node, "visit.node");
    if (current.current !== pid) {
      throw new Error(`finish expects current process ${String(pid)}`);
    }
    const process = processOf(current, pid);
    if (process.remaining !== 0) {
      throw new Error("finish requires a zero remaining burst");
    }
    process.state = "done";
    if (!current.completed.includes(pid)) {
      current.completed.push(pid);
    }
    closeCurrent(current);
    current.lastFinished = pid;
    releaseArrivals(current);
    return { ...current };
  },
  found(state, event) {
    const current = asSchedState(state);
    const pid = asInteger(event.payload.index, "found.index");
    if (!current.ready.includes(pid)) {
      throw new Error(`pick_shortest chose ${String(pid)}, which is not ready`);
    }
    current.ready = [pid, ...current.ready.filter((candidate) => candidate !== pid)];
    current.lastPicked = pid;
    return { ...current };
  },
  not_found(state) {
    return { ...asSchedState(state) };
  },
  probe(state) {
    // A policy comparison is a decision event but does not change state.
    return { ...asSchedState(state) };
  },
};

export { releaseArrivals, priorityReady, shortestReady, nextArrival };
export type { EventType };
