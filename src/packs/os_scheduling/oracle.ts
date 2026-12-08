/**
 * OS scheduling oracle. Independent of src/lang: it re-simulates the chosen
 * policy from the input and compares the Gantt chart and completion order.
 */

import type { OracleResult, Run } from "../../vta/types";
import {
  asInteger,
  asRecord,
  fail,
  failAt,
  messageOf,
  ok,
} from "../util";
import { schedInput, type SchedInput, type SchedProcess } from "./input";

type Policy = "fcfs" | "sjf" | "rr" | "priority";

const POLICY_BY_ALGO: Readonly<Record<string, Policy>> = {
  os_fcfs: "fcfs",
  os_sjf: "sjf",
  os_rr: "rr",
  os_priority: "priority",
};

type Segment = { pid: number; start: number; end: number };

type Reference = {
  gantt: Segment[];
  completed: number[];
  time: number;
};

function compareProcesses(left: SchedProcess, right: SchedProcess): number {
  return left.arrival - right.arrival || left.id - right.id;
}

function release(
  input: SchedInput,
  ready: number[],
  released: Set<number>,
  remaining: Map<number, number>,
  time: number,
): number[] {
  const arriving = input.processes
    .filter(
      (process) => !released.has(process.id) && process.arrival <= time,
    )
    .sort(compareProcesses);
  for (const process of arriving) {
    released.add(process.id);
    ready.push(process.id);
    remaining.set(process.id, process.burst);
  }
  return ready;
}

function choose(
  policy: Policy,
  ready: readonly number[],
  remaining: Map<number, number>,
  input: SchedInput,
): number | null {
  if (ready.length === 0) {
    return null;
  }
  if (policy !== "sjf" && policy !== "priority") {
    return ready[0] ?? null;
  }
  let best: number | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestArrival = Number.POSITIVE_INFINITY;
  for (const pid of ready) {
    const process = input.processes.find((candidate) => candidate.id === pid);
    const score =
      policy === "sjf"
        ? (remaining.get(pid) ?? Number.POSITIVE_INFINITY)
        : (process?.priority ?? Number.POSITIVE_INFINITY);
    const arrival = process?.arrival ?? Number.POSITIVE_INFINITY;
    if (
      score < bestScore ||
      (score === bestScore && arrival < bestArrival) ||
      (score === bestScore &&
        arrival === bestArrival &&
        (best === null || pid < best))
    ) {
      best = pid;
      bestScore = score;
      bestArrival = arrival;
    }
  }
  return best;
}

function reference(input: SchedInput, policy: Policy): Reference {
  const remaining = new Map<number, number>();
  const released = new Set<number>();
  let ready: number[] = [];
  const gantt: Segment[] = [];
  const completed: number[] = [];
  let time = 0;

  ready = release(input, ready, released, remaining, time);

  let guard = 0;
  while (completed.length < input.processes.length && guard < 10_000) {
    guard += 1;
    if (ready.length === 0) {
      const next = input.processes
        .filter((process) => !released.has(process.id))
        .sort(compareProcesses)[0];
      if (next === undefined) {
        break;
      }
      time = Math.max(time, next.arrival);
      ready = release(input, ready, released, remaining, time);
      continue;
    }

    const pid = choose(policy, ready, remaining, input);
    if (pid === null) {
      break;
    }
    const left = remaining.get(pid) ?? 0;
    const quantum =
      policy === "rr" ? Math.min(input.quantum, left) : left;
    if (quantum <= 0) {
      ready = ready.filter((candidate) => candidate !== pid);
      if (!completed.includes(pid)) {
        completed.push(pid);
      }
      continue;
    }
    const start = time;
    time += quantum;
    const after = left - quantum;
    remaining.set(pid, after);
    gantt.push({ pid, start, end: time });

    ready = release(input, ready, released, remaining, time);
    if (after === 0) {
      ready = ready.filter((candidate) => candidate !== pid);
      if (!completed.includes(pid)) {
        completed.push(pid);
      }
    } else if (policy === "rr") {
      // New arrivals at the same instant enter the queue before the
      // preempted process returns to the tail (the program's tick releases
      // arrivals before its preempt event).
      ready = [...ready.filter((candidate) => candidate !== pid), pid];
    }
  }

  return { gantt, completed, time };
}

function parseGantt(value: unknown): Segment[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const segments: Segment[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const record = asRecord(value[index], `final_state.gantt[${index}]`);
    segments.push({
      pid: asInteger(record["pid"], `gantt[${index}].pid`),
      start: asInteger(record["start"], `gantt[${index}].start`),
      end: asInteger(record["end"], `gantt[${index}].end`),
    });
  }
  return segments;
}

function sameSegments(
  left: readonly Segment[],
  right: readonly Segment[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every(
    (segment, index) =>
      segment.pid === right[index]?.pid &&
      segment.start === right[index]?.start &&
      segment.end === right[index]?.end,
  );
}

function sameIds(left: readonly number[], right: readonly number[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export function schedOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = schedInput(asRecord(input, "os_scheduling input"));
    const policy = POLICY_BY_ALGO[run.algo];
    if (policy === undefined) {
      return fail(
        "unknown_program",
        `the scheduling oracle does not know program ${run.algo}`,
      );
    }
    const expected = reference(parsed, policy);
    const actual = parseGantt(run.final_state.gantt);
    if (actual === null) {
      return fail("missing_gantt", "final_state.gantt is not an array");
    }
    if (!sameSegments(actual, expected.gantt)) {
      return failAt(
        "schedule_divergence",
        "the Gantt chart does not match the policy reference",
        Math.max(0, actual.length - 1),
        expected.gantt,
        actual,
      );
    }
    const completed = run.final_state.completed;
    if (!Array.isArray(completed)) {
      return fail("missing_completed", "final_state.completed is not an array");
    }
    const completedIds = completed.map((value, index) =>
      asInteger(value, `completed[${index}]`),
    );
    if (!sameIds(completedIds, expected.completed)) {
      return fail(
        "completion_order",
        "processes completed in a different order than the policy reference",
      );
    }
    const finalTime = run.final_state.time;
    if (finalTime !== expected.time) {
      return failAt(
        "finish_time",
        "the final clock does not match the policy reference",
        0,
        expected.time,
        finalTime,
      );
    }
    const processes = run.final_state.processes;
    if (Array.isArray(processes)) {
      for (let index = 0; index < processes.length; index += 1) {
        const record = asRecord(processes[index], `processes[${index}]`);
        if (record["remaining"] !== 0 || record["state"] !== "done") {
          return fail(
            "unfinished_process",
            `process ${String(record["id"])} did not finish`,
          );
        }
      }
    }
    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}

export { reference as referenceSchedule };
export type { Policy as SchedulePolicy };
