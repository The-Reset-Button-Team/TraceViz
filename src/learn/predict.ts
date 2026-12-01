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

/**
 * Goal taxonomy for the yes/no prediction asked before a data fork.
 *
 * The goal only changes the wording of the question. Grading is always
 * deterministic from the runs: an outcome prediction is judged by
 * `runPassed(challenger)` and a divergence prediction by the first differing
 * step. No goal, and therefore no wording, can change a score.
 */
export type PredictionGoal =
  | "sort"
  | "search"
  | "traverse"
  | "list"
  | "container"
  | "generic";

/** One question text per goal; the single source of prediction wording. */
const GOAL_PROMPTS: Readonly<Record<PredictionGoal, string>> = Object.freeze({
  sort: "Will it still sort?",
  search: "Will it still find the right result?",
  traverse: "Will it still reach the same nodes?",
  list: "Will the list still be intact?",
  container: "Will the stack/queue order still hold?",
  generic: "Will it still finish cleanly?",
});

/**
 * Pack id -> goal. Shipped program ids are accepted as aliases so callers
 * holding a `Run.algo` (for example `binary_search`) resolve to the same goal
 * as the pack that owns the program. Arrays packs sort by default; a search
 * program selects `search` through its own id.
 */
const GOAL_BY_ID: Readonly<Record<string, PredictionGoal>> = Object.freeze({
  arrays: "sort",
  graph: "traverse",
  linked_list: "list",
  stack_queue: "container",
  bubble_sort: "sort",
  insertion_sort: "sort",
  merge_sort: "sort",
  quick_sort: "sort",
  binary_search: "search",
  graph_bfs: "traverse",
  graph_dfs: "traverse",
  linked_list_reverse: "list",
  linked_list_insert: "list",
  linked_list_delete: "list",
  linked_list_find_middle: "list",
  stack_push_pop: "container",
  queue_enqueue_dequeue: "container",
});

const DEFAULT_GOAL: PredictionGoal = "generic";

/**
 * Resolve a pack id (or shipped program id) to its prediction goal.
 * Unknown or empty ids fall back to `generic`; matching is case-insensitive
 * and ignores surrounding whitespace.
 */
export function goalForPack(packId: string): PredictionGoal {
  return GOAL_BY_ID[packId.trim().toLowerCase()] ?? DEFAULT_GOAL;
}

/** Whether a string is one of the six goal tokens. */
export function isPredictionGoal(value: string): value is PredictionGoal {
  return Object.prototype.hasOwnProperty.call(GOAL_PROMPTS, value);
}

/** The exact yes/no question text for a goal. */
export function goalPrompt(goal: PredictionGoal): string {
  return GOAL_PROMPTS[goal];
}

/** Goal token -> its prompt, or a legacy free-form phrase -> "Will <phrase>?" */
function outcomePrompt(goal: PredictionGoal | string): string {
  const cleaned = goal.trim().replace(/\?+$/, "");
  if (cleaned.length === 0) return GOAL_PROMPTS[DEFAULT_GOAL];
  if (isPredictionGoal(cleaned)) return GOAL_PROMPTS[cleaned];
  return `Will ${cleaned}?`;
}

/**
 * Yes/no question about the challenger.
 *
 * `goal` may be a goal token (see `PredictionGoal`) or a legacy free-form
 * phrase such as `"it still sort"`; both produce a "Will ...?" question.
 * The default is the generic goal, "Will it still finish cleanly?".
 */
export function outcomeQuestion(
  goal: PredictionGoal | string = DEFAULT_GOAL,
): OutcomePredictionQuestion {
  return {
    kind: "outcome",
    id: "outcome",
    prompt: outcomePrompt(goal),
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
 * Data edits ask whether the run still meets its goal; decision and code
 * edits ask where the two runs first differ.
 *
 * `goal` is optional and accepts either a `PredictionGoal` token or the
 * legacy free-form phrase, so existing `questionForEdit(kind, "it still
 * sort")` callers keep working unchanged.
 */
export function questionForEdit(
  editKind: ForkEditKind,
  goal: PredictionGoal | string = DEFAULT_GOAL,
): PredictionQuestion {
  if (editKind === "data") return outcomeQuestion(goal);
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
