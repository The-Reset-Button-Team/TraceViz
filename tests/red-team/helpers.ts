/**
 * Shared fixtures and tampering helpers for the red-team suite.
 *
 * Everything here is test-side only: the attacks clone a real run, damage one
 * thing, and then ask the public validator/labels/fork APIs whether they notice.
 */

import type { Pack, ProgramEntry } from "../../src/packs/types";
import type {
  Input,
  Run,
  State,
  TraceEvent,
  ValidationResult,
} from "../../src/vta/types";
import type { ForkRunOptions } from "../../src/fork";
import { getPack } from "../../src/packs/registry";
import { createRoot, executeRun } from "../../src/fork";
import { validateRun } from "../../src/vta/validator";
import { canonicalJson } from "../../src/vta/canonical";

export function requirePack(id: string): Pack {
  const pack = getPack(id);
  if (pack === undefined) {
    throw new Error(`test setup: pack '${id}' is not registered`);
  }
  return pack;
}

export function requireProgram(pack: Pack, id: string): ProgramEntry {
  const program = pack.programs.find((entry) => entry.id === id);
  if (program === undefined) {
    throw new Error(`test setup: ${pack.id} does not ship '${id}'`);
  }
  return program;
}

/** Options shaped the way the Workbench passes them to a run. */
export function appOptions(pack: Pack, program: ProgramEntry): ForkRunOptions {
  const options: {
    readonly algo: string;
    readonly pack: Pack;
    readonly builtins: Pack["builtins"];
    readonly reducers: Pack["reducers"];
    readonly rangeParams?: readonly [string, string];
  } = {
    algo: program.id,
    pack,
    builtins: pack.builtins,
    reducers: pack.reducers,
  };
  if (program.rangeParams !== undefined) {
    return { ...options, rangeParams: program.rangeParams };
  }
  return options;
}

export function cloneRun(run: Run): Run {
  return JSON.parse(JSON.stringify(run)) as Run;
}

export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A reference run built with the same builtins/reducers the app uses. */
export function referenceRun(
  pack: Pack,
  program: ProgramEntry,
  input: Input,
): Run {
  const tree = createRoot(program.source, input, appOptions(pack, program));
  return tree.runs[tree.rootId] as Run;
}

export function runOnce(
  pack: Pack,
  program: ProgramEntry,
  source: string,
  input: Input,
): Run {
  return executeRun(source, input, appOptions(pack, program));
}

export function validateWithPack(run: Run, pack: Pack): ValidationResult {
  return validateRun(run, {
    oracle: pack.oracle,
    reducers: pack.reducers,
  });
}

export function validateReducersOnly(run: Run, pack: Pack): ValidationResult {
  return validateRun(run, { reducers: pack.reducers });
}

export function canonical(value: unknown): string {
  return canonicalJson(value);
}

/** Renumber seq/event_id and the event_count after splicing events. */
export function renumber(run: Run): void {
  run.events.forEach((event, index) => {
    event.seq = index;
    // The emitter's stable id is part of the contract (E6), so a renumbered
    // event must carry the id its new position implies.
    event.event_id = `ev_${String(index).padStart(4, "0")}`;
  });
  run.summary.event_count = run.events.length;
}

export function firstIndexOfType(run: Run, type: TraceEvent["type"]): number {
  const index = run.events.findIndex((event) => event.type === type);
  if (index < 0) {
    throw new Error(`test setup: run has no ${type} event`);
  }
  return index;
}

export function withPayload(
  event: TraceEvent,
  patch: Record<string, unknown>,
): TraceEvent {
  return { ...event, payload: { ...event.payload, ...patch } };
}

export function stateWith(state: State, patch: Record<string, unknown>): State {
  return { ...state, ...patch };
}

/** True when a validator result is a failure at the given stage. */
export function failedAt(result: ValidationResult, stage: string): boolean {
  return !result.ok && result.stage === stage;
}

export function reasonOf(result: ValidationResult): string {
  return result.ok
    ? "accepted"
    : `${result.stage}/${result.code}: ${result.message}`;
}
