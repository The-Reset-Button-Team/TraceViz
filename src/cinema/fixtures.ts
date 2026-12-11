/**
 * Deterministic Cinema fixtures for tests and local demos. Not part of the
 * public surface; no algorithm logic lives here, only literal trace data.
 */

import { replayEvents } from "../vta/reducer";
import type { Run, State, TraceEvent } from "../vta/types";
import type { CinemaSessionInput, CinemaTheme } from "./types";

const BASE_ARRAY: readonly number[] = [3, 1, 2];

export type RunFixtureOptions = {
  readonly compareCount?: number;
  readonly trailingSwap?: boolean;
  readonly id?: string;
  readonly sourceLine?: number;
};

function compareEvent(seq: number, sourceLine?: number): TraceEvent {
  return {
    seq,
    event_id: `e${String(seq)}`,
    type: "compare",
    payload: { i: 0, j: 1, left: 3, right: 1, result: 1 },
    ...(sourceLine === undefined ? {} : { source_ref: { line: sourceLine } }),
  };
}

function swapEvent(seq: number): TraceEvent {
  return {
    seq,
    event_id: `e${String(seq)}`,
    type: "swap",
    payload: { i: 0, j: 1, before: [3, 1], after: [1, 3] },
  };
}

/**
 * A valid array run: N no-op compares, optionally followed by one swap. The
 * compares never change the array, so the run stays replay-valid at any N.
 */
export function makeRun(options: RunFixtureOptions = {}): Run {
  const compareCount = Math.max(0, Math.floor(options.compareCount ?? 3));
  const events: TraceEvent[] = [];
  for (let index = 0; index < compareCount; index += 1) {
    events.push(compareEvent(index, options.sourceLine));
  }
  if (options.trailingSwap === true) {
    events.push(swapEvent(events.length));
  }

  const initial: State = { array: [...BASE_ARRAY] };
  const states = replayEvents(initial, events);
  const finalState = states[states.length - 1] ?? initial;

  return {
    id: options.id ?? "run-cinema-test",
    algo: "bubble_sort",
    program: "cinema-fixture",
    input: { array: [...BASE_ARRAY] },
    overrides: [],
    events,
    initial_state: initial,
    final_state: finalState,
    status: "completed",
    summary: { event_count: events.length, steps: events.length },
  };
}

export function makeInput(
  run: Run = makeRun(),
  overrides: Partial<CinemaSessionInput> = {},
): CinemaSessionInput {
  const theme: CinemaTheme = "dark";
  return {
    run,
    packId: "arrays",
    template: "ArrayRow",
    theme,
    programId: "bubble_sort",
    label: "Reference",
    validationOk: true,
    validationHash: "fixture-hash",
    ...overrides,
  };
}
