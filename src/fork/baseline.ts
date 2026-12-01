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

/** First event (type or payload) where the challenger leaves the baseline. */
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
