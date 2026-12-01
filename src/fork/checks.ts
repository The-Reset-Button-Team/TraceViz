/**
 * Check run (docs/vta-spec.md section 6).
 *
 * Learner code is executed on N = 50 seeded pack inputs and every run is put
 * through the validator's schema -> sequence -> replay -> postconditions ->
 * limits stages (invariants are reference-only, so they are not supplied).
 *
 * The first failure is returned with its input. For packs whose input carries
 * a numeric array, a simple greedy shrinker removes elements while the same
 * failure code persists, so the learner sees the smallest failing array found.
 */

import type { Limits } from "../lang";
import type { BuiltinSpec, Pack, Reducer } from "../packs/types";
import type { EventType, Input, Run, ValidationError } from "../vta/types";
import { validateRun } from "../vta";
import { executeRun, type ForkRunOptions } from "./tree";

/** Contract count: "learner code is run on N=50 seeded random inputs". */
export const CHECK_INPUT_COUNT = 50;

/**
 * Sorting programs need unsorted seed arrays. `arrays.generateInput` is
 * non-decreasing so binary search gets valid input; without a shuffle a no-op
 * (compare-only) sort would pass every check.
 */
const SORTING_PROGRAMS: ReadonlySet<string> = new Set([
  "bubble_sort",
  "insertion_sort",
  "merge_sort",
  "quick_sort",
]);

/** How a failing input failed. */
export type CheckFailureKind = "validation" | "error" | "limit";

export type ShrunkFailure = {
  readonly input: Input;
  readonly run: Run;
  readonly error: ValidationError;
};

export type CheckFailure = {
  readonly kind: CheckFailureKind;
  readonly seed: number;
  readonly input: Input;
  readonly run: Run;
  readonly error: ValidationError;
  /** Smallest same-code failing input found, or null when none/disabled. */
  readonly shrunk: ShrunkFailure | null;
};

export type CheckSuccess = {
  readonly ok: true;
  readonly passes: number;
  readonly total: number;
};

export type CheckFailing = {
  readonly ok: false;
  readonly passes: number;
} & CheckFailure & { readonly total: number };

export type CheckResult = CheckSuccess | CheckFailing;

export type CheckOptions = {
  /** Number of inputs, default 50. Normal callers should not change it. */
  readonly inputs?: number;
  /** Program id used by the pack oracle to pick its oracle class. */
  readonly algo?: string;
  readonly rangeParams?: readonly [string, string] | null;
  readonly limits?: Partial<Limits>;
  /** Default true. Set false to skip shrinking. */
  readonly shrink?: boolean;
  /** First seed, default 0. Keeps a check reproducible. */
  readonly seedOffset?: number;
};

function failureStage(run: Run): CheckFailureKind | null {
  if (run.status === "limit") {
    return "limit";
  }
  if (run.status === "error") {
    return "error";
  }
  return null;
}

function statusError(run: Run, kind: CheckFailureKind): ValidationError {
  const failure = run.failure;
  if (kind === "limit") {
    return {
      ok: false,
      stage: "limits",
      code: failure?.code ?? "step_limit",
      message: failure?.message ?? "The run stopped at the step limit.",
      seq: failure?.seq ?? 0,
    };
  }
  return {
    ok: false,
    stage: "replay",
    code: failure?.code ?? "runtime_error",
    message: failure?.message ?? "The program stopped with a runtime error.",
    seq: failure?.seq ?? 0,
  };
}

type OneCheck = {
  readonly run: Run;
  readonly error: ValidationError | null;
  readonly kind: CheckFailureKind | null;
};

function checkOne(
  source: string,
  pack: Pack,
  input: Input,
  runOptions: ForkRunOptions,
): OneCheck {
  const run = executeRun(source, input, runOptions);
  const kind = failureStage(run);
  if (kind !== null) {
    return { run, error: statusError(run, kind), kind };
  }
  const validation = validateRun(run, {
    oracle: pack.oracle,
    reducers: pack.reducers,
    ...(runOptions.limits === undefined ? {} : { limits: runOptions.limits }),
  });
  if (!validation.ok) {
    return { run, error: validation, kind: "validation" };
  }
  return { run, error: null, kind: null };
}

function numericArrayKey(input: Input): string | null {
  if (Array.isArray(input["arr"])) {
    return "arr";
  }
  if (Array.isArray(input["array"])) {
    return "array";
  }
  return null;
}

function sameFailure(left: ValidationError, right: ValidationError): boolean {
  return left.code === right.code && left.stage === right.stage;
}

/**
 * Greedy one-element-at-a-time shrink. Bounded to avoid pathological checks;
 * returns the smallest failing input seen with the same code and stage.
 */
function shrinkFailure(
  source: string,
  pack: Pack,
  input: Input,
  error: ValidationError,
  runOptions: ForkRunOptions,
  maxAttempts = 256,
): ShrunkFailure | null {
  let current = input;
  let best: ShrunkFailure | null = null;
  let attempts = 0;

  for (;;) {
    const key = numericArrayKey(current);
    if (key === null) {
      return best;
    }
    const array = current[key];
    if (!Array.isArray(array) || array.length === 0) {
      return best;
    }

    let improved = false;
    for (let index = 0; index < array.length; index += 1) {
      if (attempts >= maxAttempts) {
        return best;
      }
      attempts += 1;
      const candidate: Input = {
        ...current,
        [key]: array.filter((_item, position) => position !== index),
      };
      let shaped: Input;
      try {
        shaped = pack.inputSchema.parse(candidate);
      } catch {
        continue;
      }
      const checked = checkOne(source, pack, shaped, runOptions);
      if (
        checked.error !== null &&
        sameFailure(checked.error, error)
      ) {
        current = shaped;
        best = { input: shaped, run: checked.run, error: checked.error };
        improved = true;
        break;
      }
    }
    if (!improved) {
      return best;
    }
  }
}

/** Program id used for oracle/shuffle decisions, mirroring `executeRun`. */
function resolveCheckAlgo(
  pack: Pack,
  source: string,
  algo: string | undefined,
): string {
  if (algo !== undefined && algo !== "") {
    return algo;
  }
  const bySource = pack.programs.find((entry) => entry.source === source);
  if (bySource !== undefined) {
    return bySource.id;
  }
  return pack.programs[0]?.id ?? pack.id;
}

/** Deterministic Fisher-Yates over a generated check input's numeric array. */
function shuffledInput(input: Input, seed: number): Input {
  const raw = input["arr"] ?? input["array"];
  if (!Array.isArray(raw)) {
    return input;
  }
  const values = raw.filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  let state = (seed + 1) * 2654435761;
  const next = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapAt = Math.floor(next() * (index + 1));
    const value = values[index];
    const other = values[swapAt];
    if (value !== undefined && other !== undefined) {
      values[index] = other;
      values[swapAt] = value;
    }
  }
  return { ...input, arr: values };
}

/**
 * A seeded check input. Sorting programs get a deterministic shuffle so a
 * program that never sorts cannot pass on already-sorted generator output.
 */
function checkInput(
  pack: Pack,
  source: string,
  algo: string | undefined,
  seed: number,
): Input {
  const generated = pack.generateInput(seed);
  const resolved = resolveCheckAlgo(pack, source, algo);
  return SORTING_PROGRAMS.has(resolved)
    ? shuffledInput(generated, seed)
    : generated;
}

function runOptionsFor(pack: Pack, options: CheckOptions): ForkRunOptions {
  const runOptions: {
    pack: Pack;
    builtins: readonly BuiltinSpec[];
    reducers: Partial<Record<EventType, Reducer>>;
    algo?: string;
    rangeParams?: readonly [string, string] | null;
    limits?: Partial<Limits>;
  } = {
    pack,
    builtins: pack.builtins,
    reducers: pack.reducers,
  };
  if (options.algo !== undefined) {
    runOptions.algo = options.algo;
  }
  if (options.rangeParams !== undefined) {
    runOptions.rangeParams = options.rangeParams;
  }
  if (options.limits !== undefined) {
    runOptions.limits = options.limits;
  }
  return runOptions;
}

/**
 * Run learner `source` on seeded pack inputs through the validator. Returns
 * `{ ok: true, passes: N }` only when every run passed; otherwise the first
 * failing input (and its shrunk form when possible).
 */
export function runChecks(
  source: string,
  pack: Pack,
  options: CheckOptions = {},
): CheckResult {
  const total = options.inputs ?? CHECK_INPUT_COUNT;
  const seedOffset = options.seedOffset ?? 0;
  const runOptions = runOptionsFor(pack, options);
  let passes = 0;

  for (let offset = 0; offset < total; offset += 1) {
    const seed = seedOffset + offset;
    const input = pack.inputSchema.parse(
      checkInput(pack, source, options.algo, seed),
    );
    const checked = checkOne(source, pack, input, runOptions);
    if (checked.error === null) {
      passes += 1;
      continue;
    }
    const error = checked.error;
    const shrunk =
      options.shrink === false
        ? null
        : shrinkFailure(source, pack, input, error, runOptions);
    return {
      ok: false,
      passes,
      total,
      kind: checked.kind ?? "validation",
      seed,
      input,
      run: checked.run,
      error,
      shrunk,
    };
  }

  return { ok: true, passes, total };
}

/** Alias matching the contract's "check run" wording. */
export const checkRun = runChecks;
