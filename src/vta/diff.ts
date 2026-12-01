/**
 * Run divergence.
 *
 * Events are compared first by type + payload (the contract's definition of
 * divergence), then replayed states are compared. For state divergence `seq`
 * is a stateAt index (0 = initial state, i + 1 = after event i).
 */

import type { Run, State } from "./types";
import { canonicalJson } from "./canonical";
import { applyEvent, VtaError } from "./reducer";

export type DivergenceKind = "event" | "state";

export type Divergence = {
  seq: number;
  kind: DivergenceKind;
};

function jsonEqual(left: unknown, right: unknown): boolean {
  try {
    return canonicalJson(left) === canonicalJson(right);
  } catch {
    return false;
  }
}

/**
 * First divergence between two runs, or null when they are identical.
 * Event payloads and states are compared with canonical JSON (key order is
 * irrelevant). Event ids and source refs are not part of the comparison.
 */
export function firstDivergence(
  runA: Run,
  runB: Run,
): Divergence | null {
  const common = Math.min(runA.events.length, runB.events.length);
  for (let index = 0; index < common; index += 1) {
    const eventA = runA.events[index];
    const eventB = runB.events[index];
    if (eventA === undefined || eventB === undefined) {
      return { seq: index, kind: "event" };
    }
    if (
      eventA.type !== eventB.type ||
      !jsonEqual(eventA.payload, eventB.payload)
    ) {
      return { seq: index, kind: "event" };
    }
  }
  if (runA.events.length !== runB.events.length) {
    return { seq: common, kind: "event" };
  }

  if (!jsonEqual(runA.initial_state, runB.initial_state)) {
    return { seq: 0, kind: "state" };
  }

  let stateA: State = runA.initial_state;
  let stateB: State = runB.initial_state;
  for (let index = 0; index < runA.events.length; index += 1) {
    const eventA = runA.events[index];
    const eventB = runB.events[index];
    if (eventA === undefined || eventB === undefined) {
      return { seq: index + 1, kind: "state" };
    }

    let nextA: State = stateA;
    let nextB: State = stateB;
    let errorA: unknown;
    let errorB: unknown;
    try {
      nextA = applyEvent(stateA, eventA);
    } catch (error) {
      errorA = error;
    }
    try {
      nextB = applyEvent(stateB, eventB);
    } catch (error) {
      errorB = error;
    }

    if (errorA !== undefined || errorB !== undefined) {
      if (errorA !== undefined && errorB !== undefined) {
        const codeA = errorA instanceof VtaError ? errorA.code : String(errorA);
        const codeB = errorB instanceof VtaError ? errorB.code : String(errorB);
        if (codeA === codeB) {
          return null;
        }
      }
      return { seq: index + 1, kind: "state" };
    }

    stateA = nextA;
    stateB = nextB;
    if (!jsonEqual(stateA, stateB)) {
      return { seq: index + 1, kind: "state" };
    }
  }

  // Replayed states agree; a differing declared final_state is still a state
  // divergence (it means one of the runs is invalid).
  if (!jsonEqual(runA.final_state, runB.final_state)) {
    return { seq: runA.events.length, kind: "state" };
  }

  return null;
}
