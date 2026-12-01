/**
 * Pre-fork prediction (docs/vta-spec.md section 9).
 *
 * One deterministic question before a fork runs. Grading compares the answer
 * with the actual runs; there is no LLM judge and no duplicate oracle.
 */

import type { Run, TraceEvent } from "../vta/types";

export type PredictionKind = "outcome" | "divergence";

export type OutcomePredictionQuestion = {
  kind: "outcome";
  id: string;
  prompt: string;
  answerKind: "yes_no";
};

export type DivergencePredictionQuestion = {
  kind: "divergence";
  id: string;
  prompt: string;
  answerKind: "step";
};

export type PredictionQuestion =
  | OutcomePredictionQuestion
  | DivergencePredictionQuestion;

export type PredictionAnswer = boolean | number;

export type PredictionGrade = {
  question: PredictionQuestion;
  predicted: PredictionAnswer;
  actual: boolean | number | null;
  correct: boolean;
};

export type PredictionRunResult = {
  question: PredictionQuestion;
  baseline: Run;
  challenger: Run;
};

export type ForkEditKind = "data" | "decision" | "code";

const DEFAULT_OUTCOME_GOAL = "it still pass the checks";

/**
 * Yes/no question about the challenger. The default goal is deliberately
 * generic; callers may pass a pack-specific phrase such as "it still sort".
 */
export function outcomeQuestion(goal: string = DEFAULT_OUTCOME_GOAL): OutcomePredictionQuestion {
  const cleaned = goal.trim().replace(/\?+$/, "");
  return {
    kind: "outcome",
    id: "outcome",
    prompt: `Will ${cleaned}?`,
    answerKind: "yes_no",
  };
}

/** Which step the challenger first differs from the baseline. */
export function divergenceQuestion(): DivergencePredictionQuestion {
  return {
    kind: "divergence",
    id: "divergence",
    prompt: "Which step diverges first?",
    answerKind: "step",
  };
}

/**
 * Data edits ask whether the run still passes; decision and code edits ask
 * where the two runs first differ.
 */
export function questionForEdit(
  editKind: ForkEditKind,
  outcomeGoal: string = DEFAULT_OUTCOME_GOAL,
): PredictionQuestion {
  if (editKind === "data") return outcomeQuestion(outcomeGoal);
  return divergenceQuestion();
}

export const questionForFork = questionForEdit;

/**
 * A run that completed without validator/oracle failure. The oracle verdict
 * already lives in src/vta, so learn does not re-implement it.
 */
export function runPassed(run: Run): boolean {
  return run.status === "completed" && run.failure === undefined;
}

/**
 * First step where event type or payload differs; null when identical.
 * Events are contiguous from seq 0, so the array index is the step.
 */
export function firstDivergenceSeq(baseline: Run, challenger: Run): number | null {
  const shared = Math.min(baseline.events.length, challenger.events.length);
  for (let index = 0; index < shared; index += 1) {
    const left = baseline.events[index];
    const right = challenger.events[index];
    if (left === undefined || right === undefined) return index;
    if (left.type !== right.type) return index;
    if (canonicalValue(left.payload) !== canonicalValue(right.payload)) return index;
  }
  if (baseline.events.length === challenger.events.length) return null;
  return shared;
}

export function gradePrediction(
  question: PredictionQuestion,
  predicted: PredictionAnswer,
  baseline: Run,
  challenger: Run,
): PredictionGrade {
  if (question.kind === "outcome") {
    const actual = runPassed(challenger);
    const correct = typeof predicted === "boolean" && predicted === actual;
    return { question, predicted, actual, correct };
  }

  const actual = firstDivergenceSeq(baseline, challenger);
  const validStep = typeof predicted === "number" && Number.isInteger(predicted) && predicted >= 0;
  const correct = validStep && actual !== null && predicted === actual;
  return { question, predicted, actual, correct };
}

/** Convenience wrapper matching the lane contract: checkPrediction(runResult, answer). */
export function checkPrediction(
  runResult: PredictionRunResult,
  answer: PredictionAnswer,
): PredictionGrade {
  return gradePrediction(
    runResult.question,
    answer,
    runResult.baseline,
    runResult.challenger,
  );
}

/** Canonical event payload: sorted keys, no whitespace. */
export function canonicalValue(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (Array.isArray(value)) {
    return `[${value.map(canonicalValue).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalValue(record[key])}`)
      .join(",")}}`;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  return String(value);
}

/** Kept for callers that already have events rather than whole runs. */
export function eventsDivergeAt(
  baseline: readonly TraceEvent[],
  challenger: readonly TraceEvent[],
): number | null {
  const shared = Math.min(baseline.length, challenger.length);
  for (let index = 0; index < shared; index += 1) {
    const left = baseline[index];
    const right = challenger[index];
    if (left === undefined || right === undefined) return index;
    if (left.type !== right.type) return index;
    if (canonicalValue(left.payload) !== canonicalValue(right.payload)) return index;
  }
  return baseline.length === challenger.length ? null : shared;
}
