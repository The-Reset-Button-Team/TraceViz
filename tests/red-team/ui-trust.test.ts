/**
 * UI trust-label attacks (agent catalogue: "UI trust").
 *
 * A failed or tampered run must never show `Reference` or `Passes checks`, and
 * the badge text must agree with the run status.
 */

import { describe, expect, it } from "vitest";
import type { Input, Run } from "../../src/vta/types";
import { executeRun } from "../../src/fork";
import {
  checksLabel,
  combineLabels,
  errorLabel,
  failureLabel,
  labelRun,
  limitLabel,
  referenceLabel,
} from "../../src/fork/labels";
import { labelForRun } from "../../src/app/run-session";
import {
  appOptions,
  cloneRun,
  requirePack,
  requireProgram,
  referenceRun,
  validateWithPack,
  withPayload,
} from "./helpers";

const arrays = requirePack("arrays");
const bubble = requireProgram(arrays, "bubble_sort");
const INPUT: Input = { arr: [3, 1, 2] };
const OPTIONS = appOptions(arrays, bubble);
const PASSING = { ok: true, passes: 50, total: 50 } as const;

function tampered(): Run {
  const run = cloneRun(referenceRun(arrays, bubble, INPUT));
  const index = run.events.findIndex((event) => event.type === "compare");
  run.events[index] = withPayload(run.events[index]!, { left: 99 });
  return run;
}

function isReferenceOrPasses(label: string): boolean {
  return label === "Reference" || label.startsWith("Passes checks");
}

describe("trust labels: clean evidence", () => {
  it("a clean reference run is labelled Reference", () => {
    const run = referenceRun(arrays, bubble, INPUT);
    expect(labelRun(run, { reference: true })).toBe("Reference");
    expect(labelForRun(run, bubble)).toBe("Reference");
  });

  it("clean learner code with 50 passing checks is labelled Passes checks (50 inputs)", () => {
    const run = cloneRun(referenceRun(arrays, bubble, INPUT));
    expect(labelRun(run, { checks: PASSING })).toBe(
      "Passes checks (50 inputs)",
    );
  });

  it("a clean run with no evidence makes only the weakest claim", () => {
    const run = cloneRun(referenceRun(arrays, bubble, INPUT));
    expect(labelRun(run)).toBe("Passes checks (0 inputs)");
  });
});

describe("trust labels: failed runs never overclaim", () => {
  it("a stopped run stays Stopped with reference and passing evidence", () => {
    const stopped = executeRun(bubble.source, INPUT, {
      ...OPTIONS,
      limits: { maxSteps: 3 },
    });
    expect(stopped.status).toBe("limit");
    const label = labelRun(stopped, { reference: true, checks: PASSING });
    expect(label).toBe("Stopped: step limit");
    expect(isReferenceOrPasses(label)).toBe(false);
  });

  it("an errored run stays Error with reference and passing evidence", () => {
    const errored = executeRun("let x = 1 / 0", INPUT, OPTIONS);
    expect(errored.status).toBe("error");
    const label = labelRun(errored, { reference: true, checks: PASSING });
    expect(label.startsWith("Error:")).toBe(true);
    expect(isReferenceOrPasses(label)).toBe(false);
  });

  it("a completed run carrying a failure is labelled Fails", () => {
    const run = cloneRun(referenceRun(arrays, bubble, INPUT));
    run.failure = {
      code: "not_sorted",
      seq: 7,
      message: "the final array is not sorted",
    };
    const label = labelRun(run, { reference: true, checks: PASSING });
    expect(label).toMatch(/^Fails: .+ @ step 7$/);
    expect(isReferenceOrPasses(label)).toBe(false);
  });

  it("labels never upgrade when combined in either order", () => {
    expect(combineLabels("Reference", "Passes checks (50 inputs)")).toBe(
      "Passes checks (50 inputs)",
    );
    expect(combineLabels("Passes checks (50 inputs)", "Reference")).toBe(
      "Passes checks (50 inputs)",
    );
    expect(combineLabels("Fails: x @ step 1", "Error: boom")).toBe(
      "Error: boom",
    );
    expect(combineLabels("Error: boom", "Stopped: step limit")).toBe(
      "Stopped: step limit",
    );
  });
});

describe("trust labels: badge text matches status", () => {
  it("maps every status to its badge family", () => {
    expect(referenceLabel()).toBe("Reference");
    expect(checksLabel(PASSING)).toBe("Passes checks (50 inputs)");
    expect(limitLabel()).toBe("Stopped: step limit");
    expect(errorLabel("boom")).toBe("Error: boom");
    expect(failureLabel({ code: "not_sorted", seq: 3 })).toMatch(
      /^Fails: .+ @ step 3$/,
    );
    expect(
      checksLabel({
        ok: false,
        passes: 0,
        total: 50,
        kind: "validation",
        seed: 0,
        input: {},
        run: cloneRun(referenceRun(arrays, bubble, INPUT)),
        error: { ok: false, stage: "postconditions", code: "not_sorted", seq: 2, message: "x" },
        shrunk: null,
      }),
    ).toMatch(/^Fails: .+ @ step 2$/);
  });
});

describe("trust labels: tampered traces", () => {
  it("the tampered fixture really fails validation", () => {
    expect(validateWithPack(tampered(), arrays).ok).toBe(false);
  });

  it.fails("never labels a tampered trace Reference", () => {
    // ESCAPE: labelRun only folds run.status/run.failure; it does not consider
    // validation. A corrupted event stream with status "completed" stays
    // "Reference" (and the Workbench's labelOf does the same).
    const label = labelRun(tampered(), { reference: true });
    expect(label).not.toBe("Reference");
  });

  it.fails("never labels a tampered trace Passes checks", () => {
    // ESCAPE: passing checks are source-level evidence; the displayed run can
    // still be corrupt without the label noticing.
    const label = labelRun(tampered(), { checks: PASSING });
    expect(label.startsWith("Passes checks")).toBe(false);
  });

  it("run-session labelForRun never overclaims a tampered trace", () => {
    // Fixed in src/app/run-session.ts: labelForRun resolves the owning pack and
    // folds a validateRun failure into the displayed label (E26).
    const label = labelForRun(tampered(), bubble);
    expect(isReferenceOrPasses(label)).toBe(false);
  });
});
