/**
 * Study metrics. Render/cinema telemetry and test scores are summarised per
 * arm. Targets live in `targets`; observed values live in `observed` and are
 * never mixed (docs/research/evidence-notes.md, item 10).
 */

import {
  STUDY_ARMS,
  STUDY_PHASES,
  type ArmMetrics,
  type CinemaMetrics,
  type PhaseMetrics,
  type RenderMetrics,
  type StudyArm,
  type StudyEvent,
  type StudyMetrics,
  type StudyPhase,
  type StudyState,
  type StudyTargets,
} from "./types";

export const STUDY_TARGETS: StudyTargets = Object.freeze({
  traceFidelity: 100,
});

type PhaseAcc = {
  tests: number;
  correct: number;
  total: number;
  scoreSum: number;
};

type ArmAcc = {
  n: number;
  runs: number;
  fidelitySum: number;
  fidelityCount: number;
  ttffMs: number[];
  cacheRequests: number;
  cacheHits: number;
  forkUpdates: number;
  forkReuseSum: number;
  forkReuseCount: number;
  speedChanges: number;
  seeks: number;
  exports: number;
  exportBytes: number;
  tests: Record<StudyPhase, PhaseAcc>;
};

function emptyPhase(): PhaseAcc {
  return { tests: 0, correct: 0, total: 0, scoreSum: 0 };
}

function emptyArm(): ArmAcc {
  return {
    n: 0,
    runs: 0,
    fidelitySum: 0,
    fidelityCount: 0,
    ttffMs: [],
    cacheRequests: 0,
    cacheHits: 0,
    forkUpdates: 0,
    forkReuseSum: 0,
    forkReuseCount: 0,
    speedChanges: 0,
    seeks: 0,
    exports: 0,
    exportBytes: 0,
    tests: {
      pre: emptyPhase(),
      post: emptyPhase(),
      delayed: emptyPhase(),
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberField(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): number | null {
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function booleanField(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): boolean | null {
  const value = payload[key];
  return typeof value === "boolean" ? value : null;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? null;
  const left = sorted[middle - 1];
  const right = sorted[middle];
  if (left === undefined || right === undefined) return null;
  return (left + right) / 2;
}

function phaseForEvent(event: StudyEvent): StudyPhase | null {
  switch (event.type) {
    case "pre_test":
      return "pre";
    case "post_test":
      return "post";
    case "delayed_test":
      return "delayed";
    default:
      return null;
  }
}

function applyTest(acc: ArmAcc, event: StudyEvent, phase: StudyPhase): void {
  const phaseAcc = acc.tests[phase];
  const payload = event.payload;
  const correct = numberField(payload, "correct");
  const total = numberField(payload, "total");
  const score = numberField(payload, "score");
  if (correct === null || total === null) return;
  phaseAcc.tests += 1;
  phaseAcc.correct += correct;
  phaseAcc.total += total;
  if (score !== null) {
    phaseAcc.scoreSum += score;
  } else if (total > 0) {
    phaseAcc.scoreSum += correct / total;
  }
}

function applyTelemetry(acc: ArmAcc, event: StudyEvent): void {
  const payload = event.payload;
  const kind = payload["kind"];
  if (kind === "ttff") {
    const ms = numberField(payload, "ms");
    if (ms !== null) acc.ttffMs.push(ms);
    return;
  }
  if (kind === "cache_hit") {
    const hit = booleanField(payload, "hit");
    if (hit !== null) {
      acc.cacheRequests += 1;
      if (hit) acc.cacheHits += 1;
    }
    return;
  }
  if (kind === "fork_update") {
    acc.forkUpdates += 1;
    const reused = numberField(payload, "reused");
    if (reused !== null) {
      acc.forkReuseSum += reused;
      acc.forkReuseCount += 1;
    }
    return;
  }
  if (kind === "speed") {
    acc.speedChanges += 1;
    return;
  }
  if (kind === "seek") {
    acc.seeks += 1;
    return;
  }
  if (kind === "export") {
    acc.exports += 1;
    const bytes = numberField(payload, "bytes");
    if (bytes !== null) acc.exportBytes += bytes;
  }
}

function applyEvent(acc: ArmAcc, event: StudyEvent): void {
  if (event.type === "run") {
    acc.runs += 1;
    if (isRecord(event.payload)) {
      const fidelity = numberField(event.payload, "traceFidelity");
      if (fidelity !== null) {
        acc.fidelitySum += fidelity;
        acc.fidelityCount += 1;
      }
    }
    return;
  }
  const phase = phaseForEvent(event);
  if (phase !== null) {
    applyTest(acc, event, phase);
    return;
  }
  if (event.type === "video" || event.type === "telemetry") {
    applyTelemetry(acc, event);
  }
}

function phaseMetrics(acc: PhaseAcc): PhaseMetrics {
  return Object.freeze({
    tests: acc.tests,
    meanScore: acc.tests === 0 ? null : acc.scoreSum / acc.tests,
    correct: acc.correct,
    total: acc.total,
  });
}

function renderMetrics(acc: ArmAcc): RenderMetrics {
  return Object.freeze({
    runs: acc.runs,
    traceFidelityMean:
      acc.fidelityCount === 0 ? null : acc.fidelitySum / acc.fidelityCount,
  });
}

function cinemaMetrics(acc: ArmAcc): CinemaMetrics {
  return Object.freeze({
    ttffSamples: acc.ttffMs.length,
    ttffMsMean: mean(acc.ttffMs),
    ttffMsMedian: median(acc.ttffMs),
    cacheRequests: acc.cacheRequests,
    cacheHitRate:
      acc.cacheRequests === 0 ? null : acc.cacheHits / acc.cacheRequests,
    forkUpdates: acc.forkUpdates,
    forkReuseMean:
      acc.forkReuseCount === 0 ? null : acc.forkReuseSum / acc.forkReuseCount,
    speedChanges: acc.speedChanges,
    seeks: acc.seeks,
    exports: acc.exports,
    exportBytes: acc.exportBytes,
  });
}

function armMetrics(arm: StudyArm, acc: ArmAcc): ArmMetrics {
  return Object.freeze({
    arm,
    n: acc.n,
    render: renderMetrics(acc),
    cinema: cinemaMetrics(acc),
    tests: Object.freeze({
      pre: phaseMetrics(acc.tests.pre),
      post: phaseMetrics(acc.tests.post),
      delayed: phaseMetrics(acc.tests.delayed),
    }),
  });
}

/**
 * Summarise one or more local study records. A participant contributes to the
 * arm in their immutable assignment; unassigned records are ignored.
 */
export function summarizeStates(
  states: readonly StudyState[],
  now: string | number | Date = Date.now(),
): StudyMetrics {
  const accumulators = new Map<StudyArm, ArmAcc>(
    STUDY_ARMS.map((arm) => [arm, emptyArm()]),
  );

  for (const state of states) {
    const arm = state.assignment?.arm;
    if (arm === undefined) continue;
    const acc = accumulators.get(arm);
    if (acc === undefined) continue;
    acc.n += 1;
    for (const event of state.events) applyEvent(acc, event);
  }

  const generatedAt = (now instanceof Date ? now : new Date(now)).toISOString();
  const byArm = STUDY_ARMS.map((arm) => {
    const acc = accumulators.get(arm) ?? emptyArm();
    return armMetrics(arm, acc);
  });

  return Object.freeze({
    targets: STUDY_TARGETS,
    observed: Object.freeze({
      generatedAt,
      byArm: Object.freeze(byArm),
    }),
  });
}

export function summarizeStudy(
  state: StudyState,
  now: string | number | Date = Date.now(),
): StudyMetrics {
  return summarizeStates([state], now);
}

/** Convenience for UI progress: how many phases are recorded. */
export function completedPhaseCount(state: StudyState): number {
  let count = 0;
  for (const phase of STUDY_PHASES) {
    if (state.events.some((event) => event.type === `${phase}_test`)) count += 1;
  }
  return count;
}
