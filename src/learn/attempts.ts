/**
 * In-memory learner action log (docs/vta-spec.md section 9).
 * No storage in the MVP.
 */

export type AttemptKind = "predict" | "fork" | "code";

export type Attempt = {
  runId: string;
  kind: AttemptKind;
  predicted: unknown;
  actual: unknown;
  correct: boolean;
  ms: number;
};

export type AttemptLog = {
  /** Entries in recording order. Use the functions below rather than editing directly. */
  readonly entries: Attempt[];
};

export function createAttemptLog(): AttemptLog {
  return { entries: [] };
}

/** Process-local log for the default Workbench session. */
export const defaultAttemptLog: AttemptLog = createAttemptLog();

export function recordAttempt(log: AttemptLog, attempt: Attempt): Attempt {
  const entry: Attempt = {
    runId: attempt.runId,
    kind: attempt.kind,
    predicted: attempt.predicted,
    actual: attempt.actual,
    correct: attempt.correct,
    ms: attempt.ms,
  };
  log.entries.push(entry);
  return entry;
}

export function attemptsForRun(log: AttemptLog, runId: string): readonly Attempt[] {
  return log.entries.filter((entry) => entry.runId === runId);
}

export function snapshotAttempts(log: AttemptLog): readonly Attempt[] {
  return [...log.entries];
}

export function getAttempts(log: AttemptLog, runId?: string): readonly Attempt[] {
  return runId === undefined ? snapshotAttempts(log) : attemptsForRun(log, runId);
}

export function clearAttempts(log: AttemptLog): void {
  log.entries.length = 0;
}
