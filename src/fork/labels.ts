/**
 * Trust labels (docs/vta-spec.md section 1).
 *
 *   Reference
 *   Passes checks (N inputs)
 *   Fails: <reason> @ step k
 *   Error: <message>
 *   Stopped: step limit
 *
 * Labels are never upgraded: `combineLabels` keeps the weaker of two labels,
 * and `labelRun` folds a run's own error/failure into any stronger evidence.
 */

import type { Run, TrustLabel, ValidationResult } from "../vta/types";
import type { CheckResult } from "./checks";
import { humanStep, reasonFor, type FailureLike } from "./explain";

export type LabelEvidence =
  | { readonly kind: "reference" }
  | { readonly kind: "checks"; readonly result: CheckResult }
  | { readonly kind: "failure"; readonly failure: FailureLike }
  | { readonly kind: "validation"; readonly result: ValidationResult }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "limit" };

const LABEL_RANK: Readonly<Record<string, number>> = {
  Reference: 0,
  "Passes checks": 1,
  Fails: 2,
  Error: 3,
  "Stopped": 4,
};

/**
 * Neutral rank: "Not checked" makes no claim, so it is an identity for
 * `combineLabels` and can never upgrade a stronger or weaker label.
 */
const NEUTRAL_RANK = -1;

function rank(label: TrustLabel): number {
  if (label === NOT_CHECKED) {
    return NEUTRAL_RANK;
  }
  const head = label.split(":")[0] ?? label;
  if (head.startsWith("Passes checks")) {
    return 1;
  }
  return LABEL_RANK[head] ?? LABEL_RANK[label] ?? 2;
}

/**
 * Honest label for a clean run with no reference/check evidence. It is not
 * success evidence and must never read as "Passes checks (0 inputs)".
 *
 * `TrustLabel` in src/vta/types.ts does not list this neutral member yet; the
 * cast keeps the public signature stable until vta-core widens the union.
 */
export const NOT_CHECKED = "Not checked" as unknown as TrustLabel;

export function notCheckedLabel(): TrustLabel {
  return NOT_CHECKED;
}

export function referenceLabel(): TrustLabel {
  return "Reference";
}

export function checksLabel(result: CheckResult): TrustLabel {
  if (result.ok) {
    return result.total === 0
      ? notCheckedLabel()
      : `Passes checks (${result.total} inputs)`;
  }
  if (result.kind === "limit") {
    return "Stopped: step limit";
  }
  if (result.kind === "error") {
    return `Error: ${result.error.message}`;
  }
  return failureLabel(result.error);
}

export function failureLabel(failure: FailureLike): TrustLabel {
  const step = humanStep(failure.seq);
  return `Fails: ${reasonFor(failure)} @ step ${step}`;
}

export function errorLabel(message: string): TrustLabel {
  return `Error: ${message}`;
}

export function limitLabel(): TrustLabel {
  return "Stopped: step limit";
}

export function labelFor(evidence: LabelEvidence): TrustLabel {
  switch (evidence.kind) {
    case "reference":
      return referenceLabel();
    case "checks":
      return checksLabel(evidence.result);
    case "failure":
      return failureLabel(evidence.failure);
    case "validation":
      return evidence.result.ok
        ? notCheckedLabel()
        : failureLabel(evidence.result);
    case "error":
      return errorLabel(evidence.message);
    case "limit":
      return limitLabel();
  }
}

/** Weaker of two labels (higher rank wins). Never upgrades. */
export function combineLabels(left: TrustLabel, right: TrustLabel): TrustLabel {
  return rank(right) > rank(left) ? right : left;
}

export type RunLabelOptions = {
  /** True when the run is the shipped reference program. */
  readonly reference?: boolean;
  /** Evidence from a 50-input check run. */
  readonly checks?: CheckResult;
  /**
   * Replay validation of the displayed run. A tampered trace can keep
   * `status: "completed"`, so validation failure must downgrade the label.
   */
  readonly validation?: ValidationResult;
};

/**
 * Label a run from its own status/failure plus optional reference/check/
 * validation evidence. A failed run can never be labelled `Reference` or
 * `Passes checks`.
 */
export function labelRun(
  run: Run,
  options: RunLabelOptions = {},
): TrustLabel {
  const evidence: LabelEvidence[] = [];
  if (run.status === "limit") {
    evidence.push({ kind: "limit" });
  } else if (run.status === "error") {
    evidence.push({
      kind: "error",
      message: run.failure?.message ?? "The program stopped with an error.",
    });
  } else if (run.failure !== undefined) {
    evidence.push({ kind: "failure", failure: run.failure });
  }
  if (options.validation !== undefined && !options.validation.ok) {
    evidence.push({ kind: "validation", result: options.validation });
  }
  if (options.checks !== undefined) {
    evidence.push({ kind: "checks", result: options.checks });
  }
  if (options.reference === true) {
    evidence.push({ kind: "reference" });
  }

  if (evidence.length === 0) {
    // A clean run with no check evidence makes no success claim at all.
    return notCheckedLabel();
  }
  const [first, ...rest] = evidence;
  return rest.reduce<TrustLabel>(
    (current, next) => combineLabels(current, labelFor(next)),
    labelFor(first as LabelEvidence),
  );
}
