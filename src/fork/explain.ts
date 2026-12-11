/**
 * Failure explanations (docs/vta-spec.md section 7).
 *
 * Templates only, from `{ code, seq, expected, actual }`. No LLM, no network,
 * no event playback: the sentence is a pure function of the failure data.
 */

export type FailureLike = {
  readonly code: string;
  readonly seq?: number | undefined;
  readonly expected?: unknown;
  readonly actual?: unknown;
  readonly message?: string | undefined;
  /**
   * Check input the failure came from (`runChecks`). Human-facing output may
   * name it; the validator `seq` contract is untouched.
   */
  readonly input?: Record<string, unknown> | undefined;
};

export type ExplainedFailure = {
  /** Validator/oracle failure code. */
  readonly code: string;
  /**
   * 1-based human step (`validator seq + 1`). The underlying validator `seq`
   * stays 0-based; only this display value is shifted.
   */
  readonly step: number;
  /** One short clause, without the step prefix, usable in a trust label. */
  readonly reason: string;
  /** Full sentence: `Step k: <reason><detail>.` or the check-input form. */
  readonly sentence: string;
  readonly expected?: unknown;
  readonly actual?: unknown;
};

/** Short, template-based reasons keyed by validator/oracle/interpreter code. */
const REASONS: Readonly<Record<string, string>> = {
  // ordering / arrays
  not_sorted: "the final array is not in non-decreasing order",
  input_not_sorted: "the input must be sorted for this search",
  compare_pre_state: "a compare does not match the array values",
  compare_result: "a compare result does not match its values",
  swap_pre_state: "a swap does not match the array values",
  swap_after_state: "a swap did not exchange the pair",
  read_pre_state: "a read does not match the array value",
  write_pre_state: "a write old value does not match the array",
  probe_pre_state: "a probe does not match the array value",
  compare_bounds: "a compare referenced a position outside the array",
  swap_bounds: "a swap referenced a position outside the array",
  read_bounds: "a read referenced a position outside the array",
  write_bounds: "a write referenced a position outside the array",
  probe_bounds: "a probe referenced a position outside the array",
  state_divergence: "the replayed state no longer matches the recorded state",
  // searching
  search_mutated_array: "the search changed the array",
  search_missed: "the search missed a value that is present",
  search_wrong_index: "the search reported the wrong index",
  search_index: "the reported index is outside the array",
  range_invalid: "the search window left the array",
  range_not_monotone: "the search window did not shrink",
  probe_outside_window: "a probe landed outside the search window",
  probe_wrong_target: "a probe does not match the target",
  probe_result: "a probe result is inconsistent",
  // graph
  queue_not_drained: "the queue was not drained",
  queue_not_empty: "the queue is not empty at the end",
  stack_not_drained: "the stack was not drained",
  stack_not_empty: "the stack is not empty at the end",
  duplicate_visit: "a node was visited twice",
  no_visits: "no nodes were visited",
  missing_input: "the input is missing a required field",
  // trace integrity
  non_contiguous_seq: "the events are not numbered contiguously",
  missing_event: "an event is missing",
  final_state: "the replayed final state does not match the recorded state",
  non_json_state: "the replayed state is not valid JSON",
  replay_error: "the trace could not be replayed",
  oracle_error: "the oracle could not judge the run",
  invariant_error: "an invariant check failed",
  error_without_failure: "the run errored without a reason",
  unknown_event: "an event type is not in the catalogue",
  bad_payload: "an event payload is malformed",
  // language / limits
  parse_error: "the program did not parse",
  division_by_zero: "the program divided by zero",
  type_error: "the program used a value of the wrong type",
  undefined_variable: "the program used an undefined variable",
  "limit.steps": "the run exceeded the step limit",
  "limit.events": "the run exceeded the event limit",
  "limit.array": "the array exceeds the size limit",
  step_limit: "the run exceeded the step limit",
  event_limit: "the run exceeded the event limit",
  call_depth: "the call depth limit was reached",
};

const PRE_STATE_CODES = new Set([
  "compare_pre_state",
  "compare_result",
  "swap_pre_state",
  "swap_after_state",
  "read_pre_state",
  "write_pre_state",
  "probe_pre_state",
  "state_divergence",
  "final_state",
]);

function truncate(text: string, max = 80): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Deterministic, locale-free rendering of an `expected`/`actual` value. */
export function formatValue(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value === null) {
    return "null";
  }
  if (typeof value === "string") {
    return `"${value}"`;
  }
  if (Array.isArray(value)) {
    return truncate(`[${value.map((item) => formatValue(item)).join(", ")}]`);
  }
  if (typeof value === "object") {
    try {
      return truncate(JSON.stringify(value));
    } catch {
      return "[object]";
    }
  }
  return String(value);
}

/**
 * 1-based human step for a validator/oracle `seq` (which stays 0-based).
 * A missing seq anchors at the first human step.
 */
export function humanStep(seq: number | undefined): number {
  return (seq ?? 0) + 1;
}

function numericCheckArray(input: Record<string, unknown>): number[] | null {
  for (const key of ["arr", "array", "values"]) {
    const value = input[key];
    if (
      Array.isArray(value) &&
      value.every((item) => typeof item === "number")
    ) {
      return value;
    }
  }
  return null;
}

/**
 * Deterministic, locale-free rendering of a check input. Numeric arrays (the
 * common array-pack case) read as `-5, -3, -9`; other inputs fall back to
 * `formatValue`.
 */
export function formatCheckInput(input: Record<string, unknown>): string {
  const array = numericCheckArray(input);
  if (array !== null) {
    return array.length === 0 ? "[]" : array.join(", ");
  }
  return formatValue(input);
}

/** Short reason clause for a failure code. Never throws. */
export function reasonFor(failure: FailureLike): string {
  return (
    REASONS[failure.code] ??
    `the run failed a check (${failure.code.replace(/[._]/g, " ")})`
  );
}

function detailFor(failure: FailureLike): string {
  const hasExpected = failure.expected !== undefined;
  const hasActual = failure.actual !== undefined;
  if (!hasExpected && !hasActual) {
    return "";
  }
  if (hasExpected && hasActual) {
    if (PRE_STATE_CODES.has(failure.code)) {
      return ` (expected ${formatValue(failure.expected)}, saw ${formatValue(
        failure.actual,
      )})`;
    }
    return ` (expected ${formatValue(failure.expected)}, got ${formatValue(
      failure.actual,
    )})`;
  }
  if (hasExpected) {
    return ` (expected ${formatValue(failure.expected)})`;
  }
  return ` (got ${formatValue(failure.actual)})`;
}

/** Turn a validator Failure into one plain sentence plus a label reason. */
export function explainFailure(failure: FailureLike): ExplainedFailure {
  const step = humanStep(failure.seq);
  const reason = reasonFor(failure);
  const prefix =
    failure.input === undefined
      ? `Step ${String(step)}`
      : `On check input ${formatCheckInput(failure.input)}, step ${String(step)}`;
  const sentence = `${prefix}: ${reason}${detailFor(failure)}.`;
  const explained: ExplainedFailure = { code: failure.code, step, reason, sentence };
  if (failure.expected !== undefined) {
    return {
      ...explained,
      expected: failure.expected,
      ...(failure.actual !== undefined ? { actual: failure.actual } : {}),
    };
  }
  if (failure.actual !== undefined) {
    return { ...explained, actual: failure.actual };
  }
  return explained;
}

/** Convenience: the full template sentence only. */
export function explainSentence(failure: FailureLike): string {
  return explainFailure(failure).sentence;
}

/**
 * Explain a `runChecks` failure, naming the failing check input. Callers with a
 * `CheckFailure` (which already carries `input`) can pass it directly.
 */
export function explainCheckFailure(check: {
  readonly error: FailureLike;
  readonly input: Record<string, unknown>;
}): ExplainedFailure {
  return explainFailure({ ...check.error, input: check.input });
}
