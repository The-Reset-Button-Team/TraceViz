import type { TraceEvent, TraceState } from "./schema";
import { stableStringify } from "./hash";
import { ReplayError, applyEvent } from "./reducer";

export type GradeResult = {
  correct: boolean;
  detail: string;
};

export type MoveResult =
  | { ok: true; state: TraceState }
  | { ok: false; error: string };

export function eventSignature(event: TraceEvent): string {
  return stableStringify({ type: event.type, payload: event.payload });
}

export function gradePrediction(
  expected: TraceEvent,
  chosen: TraceEvent,
): GradeResult {
  const expectedSignature = eventSignature(expected);
  const chosenSignature = eventSignature(chosen);
  const correct = expectedSignature === chosenSignature;
  return {
    correct,
    detail: correct
      ? "exact event match"
      : `expected ${expectedSignature}, got ${chosenSignature}`,
  };
}

export function gradeBugStep(
  expectedSeq: number,
  suspectSeq: number,
): GradeResult {
  const correct = expectedSeq === suspectSeq;
  return {
    correct,
    detail: correct
      ? `step ${String(expectedSeq)} is the corrupted step`
      : `expected step ${String(expectedSeq)}, got ${String(suspectSeq)}`,
  };
}

export function gradeMove(
  state: TraceState,
  move: TraceEvent,
): MoveResult {
  try {
    return { ok: true, state: applyEvent(state, move) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ReplayError ? error.message : String(error),
    };
  }
}
