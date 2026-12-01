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

import type { Run, TrustLabel } from "../vta/types";
import type { CheckResult } from "./checks";
import { reasonFor, type FailureLike } from "./explain";

export type LabelEvidence =
  | { readonly kind: "reference" }
  | { readonly kind: "checks"; readonly result: CheckResult }
  | { readonly kind: "failure"; readonly failure: FailureLike }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "limit" };

const LABEL_RANK: Readonly<Record<string, number>> = {
  Reference: 0,
  "Passes checks": 1,
  Fails: 2,
  Error: 3,
  "Stopped": 4,
};

function rank(label: TrustLabel): number {
  const head = label.split(":")[0] ?? label;
  if (head.startsWith("Passes checks")) {
    return 1;
  }
  return LABEL_RANK[head] ?? LABEL_RANK[label] ?? 2;
}

export function referenceLabel(): TrustLabel {
  return "Reference";
}

export function checksLabel(result: CheckResult): TrustLabel {
  if (result.ok) {
    return `Passes checks (${result.total} inputs)`;
  }
  if (result.kind === "limit") {
    return "Stopped: step limit";
  }
  if (result.kind === "error") {
    return `Error: ${result.error.message}`;
  }
  const step = result.error.seq ?? 0;
  return `Fails: ${reasonFor(result.error)} @ step ${step}`;
}

export function failureLabel(failure: FailureLike): TrustLabel {
  const step = failure.seq ?? 0;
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
};

/**
 * Label a run from its own status/failure plus optional reference/check
 * evidence. A failed run can never be labelled `Reference` or `Passes checks`.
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
  if (options.checks !== undefined) {
    evidence.push({ kind: "checks", result: options.checks });
  }
  if (options.reference === true) {
    evidence.push({ kind: "reference" });
  }

  if (evidence.length === 0) {
    // A clean run with no check evidence: weakest honest claim is "0 inputs".
    return checksLabel({ ok: true, passes: 0, total: 0 });
  }
  const [first, ...rest] = evidence;
  return rest.reduce<TrustLabel>(
    (current, next) => combineLabels(current, labelFor(next)),
    labelFor(first as LabelEvidence),
  );
}
