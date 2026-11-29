import type { Trace, TraceState } from "./schema";
import { stableStringify } from "./hash";
import { replayStates } from "./reducer";

export type PredictionAttempt = {
  correct: boolean;
};

export type CorruptionObservation = {
  rejected: boolean;
};

function percentage(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : (numerator / denominator) * 100;
}

export function predictionAccuracy(
  attempts: readonly PredictionAttempt[],
): number {
  const correct = attempts.filter((attempt) => attempt.correct).length;
  return percentage(correct, attempts.length);
}

export function corruptionRejectionRate(
  observations: readonly CorruptionObservation[],
): number {
  const rejected = observations.filter(
    (observation) => observation.rejected,
  ).length;
  return percentage(rejected, observations.length);
}

export function traceFidelity(
  trace: Trace,
  shownStates?: readonly TraceState[],
): number {
  let frames: TraceState[];
  try {
    frames = replayStates(trace);
  } catch {
    return 0;
  }

  if (shownStates === undefined) {
    const finalFrame = frames[frames.length - 1];
    if (finalFrame === undefined) {
      return 0;
    }
    return stableStringify(finalFrame) ===
      stableStringify(trace.finalState)
      ? 100
      : 0;
  }

  if (shownStates.length !== frames.length) {
    return 0;
  }

  const matches = frames.filter(
    (frame, index) =>
      stableStringify(frame) === stableStringify(shownStates[index]),
  ).length;
  return percentage(matches, frames.length);
}
