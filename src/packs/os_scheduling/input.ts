/**
 * OS scheduling input. Process ids are positive integers so TraceScript can
 * carry them as values; arrivals and bursts are integer time units.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asInteger,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const SCHED_PROCESS_LIMIT = 8;
export const SCHED_BURST_LIMIT = 20;
export const SCHED_ARRIVAL_LIMIT = 40;
export const SCHED_QUANTUM_LIMIT = 10;

export type SchedProcess = {
  id: number;
  arrival: number;
  burst: number;
  /** Lower number = higher priority; optional for older inputs. */
  priority: number;
};

export type SchedInput = {
  processes: SchedProcess[];
  quantum: number;
};

function parseProcess(value: unknown, index: number): SchedProcess {
  const record = asRecord(value, `processes[${index}]`);
  const id = asInteger(record["id"], `processes[${index}].id`);
  const arrival = asInteger(record["arrival"], `processes[${index}].arrival`);
  const burst = asInteger(record["burst"], `processes[${index}].burst`);
  const priority =
    record["priority"] === undefined
      ? 0
      : asInteger(record["priority"], `processes[${index}].priority`);
  if (id < 1) {
    throw new Error(`processes[${index}].id must be >= 1`);
  }
  if (arrival < 0 || arrival > SCHED_ARRIVAL_LIMIT) {
    throw new Error(
      `processes[${index}].arrival must be between 0 and ${String(SCHED_ARRIVAL_LIMIT)}`,
    );
  }
  if (burst < 1 || burst > SCHED_BURST_LIMIT) {
    throw new Error(
      `processes[${index}].burst must be between 1 and ${String(SCHED_BURST_LIMIT)}`,
    );
  }
  if (priority < 0 || priority > 9) {
    throw new Error(`processes[${index}].priority must be between 0 and 9`);
  }
  return { id, arrival, burst, priority };
}

export function schedInput(value: Input): SchedInput {
  const record = asRecord(value, "os_scheduling input");
  const raw = record["processes"];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("processes must be a non-empty array");
  }
  if (raw.length > SCHED_PROCESS_LIMIT) {
    throw new Error(
      `processes must contain at most ${String(SCHED_PROCESS_LIMIT)} entries`,
    );
  }
  const processes = raw.map((entry, index) => parseProcess(entry, index));
  if (new Set(processes.map((process) => process.id)).size !== processes.length) {
    throw new Error("process ids must be unique");
  }
  const quantum = asInteger(record["quantum"], "quantum");
  if (quantum < 1 || quantum > SCHED_QUANTUM_LIMIT) {
    throw new Error(
      `quantum must be between 1 and ${String(SCHED_QUANTUM_LIMIT)}`,
    );
  }
  return { processes, quantum };
}

export const schedInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const parsed = schedInput(asRecord(value, "os_scheduling input"));
    return {
      processes: parsed.processes.map((process) => ({ ...process })),
      quantum: parsed.quantum,
    };
  },
};

export function generateSchedInput(seed: number): Input {
  const random = makeRandom(seed * 31 + 7);
  const count = randomInt(random, 3, 5);
  const processes: SchedProcess[] = [];
  let arrival = 0;
  for (let index = 0; index < count; index += 1) {
    const id = index + 1;
    // Keep a mixture of shared and spread arrivals so idle gaps occur.
    arrival = Math.min(
      SCHED_ARRIVAL_LIMIT,
      arrival + randomInt(random, 0, 2),
    );
    processes.push({
      id,
      arrival,
      burst: randomInt(random, 1, 6),
      priority: randomInt(random, 1, 3),
    });
  }
  return { processes, quantum: randomInt(random, 2, 3) };
}
