import {
  CORRUPTION_KINDS,
  corruptTrace,
  replayStates,
  validateTrace,
  type InvariantCheck,
  type Trace,
  type TraceState,
} from "@traceviz/core";

export type BugHunt = {
  trace: Trace;
  targetSeq: number;
  frames: TraceState[];
  error: string;
};

export function createBugHunt(
  trace: Trace,
  invariants: readonly InvariantCheck[],
  seed: number,
): BugHunt | null {
  if (trace.events.length === 0) {
    return null;
  }

  for (let offset = 0; offset < CORRUPTION_KINDS.length; offset += 1) {
    const kind =
      CORRUPTION_KINDS[(Math.abs(seed) + offset) % CORRUPTION_KINDS.length];
    if (!kind) {
      continue;
    }
    const corrupted = corruptTrace(trace, kind, seed + offset);
    const result = validateTrace(corrupted.trace, invariants);
    if (!result.ok) {
      const rawSeq = corrupted.targetSeq ?? corrupted.trace.events.length - 1;
      const targetSeq = Math.max(
        0,
        Math.min(
          rawSeq,
          trace.events.length - 1,
          corrupted.trace.events.length - 1,
        ),
      );
      const prefixTrace: Trace = {
        ...corrupted.trace,
        events: corrupted.trace.events.slice(0, targetSeq),
      };
      let frames: TraceState[];
      try {
        frames = replayStates(prefixTrace);
      } catch {
        frames = [corrupted.trace.initialState];
      }
      return {
        trace: corrupted.trace,
        targetSeq,
        frames,
        error: result.errors[0]?.message ?? "Corrupted trace detected",
      };
    }
  }

  return null;
}
