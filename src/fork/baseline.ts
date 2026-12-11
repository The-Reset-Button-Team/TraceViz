/**
 * Baseline lane (docs/vta-spec.md section 1).
 *
 * The baseline lane is the reference program run on the same input as the
 * challenger, after any data edits have been materialised. Decision overrides
 * are challenger-only: they bend learner control flow, not the reference.
 *
 * `firstDivergence` (src/vta) is the trust-preserving way to point at the first
 * event where the challenger leaves the baseline.
 */

import type { Divergence } from "../vta";
import { firstDivergence } from "../vta";
import type { Input, Run } from "../vta/types";
import type { Pack, ProgramEntry } from "../packs/types";
import {
  applyDataOverrides,
  executeRun,
  type ForkRunOptions,
} from "./tree";

/** A reference program: source text, a pack entry, or `{ program, algo }`. */
export type ReferenceProgram =
  | string
  | ProgramEntry
  | { readonly program: string; readonly algo?: string };

function normalizeReference(reference: ReferenceProgram): {
  program: string;
  algo: string | undefined;
} {
  if (typeof reference === "string") {
    return { program: reference, algo: undefined };
  }
  if ("source" in reference) {
    return { program: reference.source, algo: reference.id };
  }
  return { program: reference.program, algo: reference.algo };
}

/** The challenger input with every recorded data override applied. */
export function effectiveInput(run: Run): Input {
  return applyDataOverrides(run.input, run.overrides);
}

/** Alias for `effectiveInput`; names the baseline lane's input explicitly. */
export function baselineInput(run: Run): Input {
  return effectiveInput(run);
}

/** The pack's shipped entry for `algo`, if any. */
export function referenceProgramFor(
  pack: Pack,
  algo: string,
): ProgramEntry | undefined {
  return (
    pack.programs.find((entry) => entry.id === algo) ?? pack.programs[0]
  );
}

/**
 * Run the reference program on the challenger's (possibly data-edited) input.
 * The result is a standalone `Run` with no parent; label it `Reference`.
 */
export function baselineRun(
  challenger: Run,
  reference: ReferenceProgram,
  options: ForkRunOptions = {},
): Run {
  const normalized = normalizeReference(reference);
  const input = effectiveInput(challenger);
  const runOptions: ForkRunOptions = { ...options, overrides: [] };
  const algo =
    options.algo ?? normalized.algo ?? challenger.algo ?? "reference";
  return executeRun(normalized.program, input, { ...runOptions, algo });
}

/**
 * True when the challenger carries at least one data edit. Such a run changed
 * the premise; its parent (the pre-edit run) is the useful comparison lane.
 */
export function isDataFork(run: Run): boolean {
  return run.overrides.some((override) => override.kind === "data");
}

/**
 * The pre-edit run to display for a data fork: its parent when the challenger
 * has a data override, otherwise `null`. Decision/code forks have no pre-edit
 * lane.
 */
export function preEditBaseline(
  challenger: Run,
  parent: Run | undefined,
): Run | null {
  return parent !== undefined && isDataFork(challenger) ? parent : null;
}

/** Both baselines a caller may expose for one challenger run. */
export type BaselineLanes = {
  /**
   * Contract baseline (spec section 1): the reference program run on the
   * challenger's effective input, after any data edit.
   */
  readonly reference: Run;
  /**
   * Pre-edit baseline: the parent run before a data edit. `null` for
   * decision/code forks and for roots.
   */
  readonly previous: Run | null;
};

/**
 * Build both baselines at once. For a data fork, show `previous` to make the
 * edit visible, while `reference` remains the contract lane. Both are plain
 * `Run`s, so `compareToBaseline(challenger, lane)` accepts either.
 */
export function baselineLanes(
  challenger: Run,
  reference: ReferenceProgram,
  options: ForkRunOptions = {},
  parent?: Run,
): BaselineLanes {
  return {
    reference: baselineRun(challenger, reference, options),
    previous: preEditBaseline(challenger, parent),
  };
}

/**
 * First event (type or payload) where the challenger leaves `baseline`.
 * Baseline-agnostic: pass the contract reference lane or the pre-edit lane.
 */
export function compareToBaseline(
  challenger: Run,
  baseline: Run,
): Divergence | null {
  return firstDivergence(challenger, baseline);
}

/** Convenience: build the baseline lane and return the first divergence. */
export function baselineDivergence(
  challenger: Run,
  reference: ReferenceProgram,
  options: ForkRunOptions = {},
): Divergence | null {
  return compareToBaseline(
    challenger,
    baselineRun(challenger, reference, options),
  );
}
