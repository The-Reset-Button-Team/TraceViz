import type { Trace, TraceState } from "./schema";
import { traceSchema } from "./schema";
import { hashTrace } from "./hash";
import { deepEqual } from "./state";
import { ReplayError, replayStates } from "./reducer";

export type InvariantResult = {
  name: string;
  ok: boolean;
  detail?: string;
};

export type InvariantCheck = (trace: Trace) => InvariantResult;

export type ValidationError = {
  code:
    | "schema"
    | "sequence"
    | "summary"
    | "replay"
    | "final_state"
    | "invariant";
  message: string;
  seq?: number;
};

export type ValidatedTrace = {
  trace: Trace;
  hash: string;
  invariants: InvariantResult[];
  frames: TraceState[];
};

export type ValidationResult =
  | ({ ok: true } & ValidatedTrace)
  | {
      ok: false;
      errors: ValidationError[];
      invariants: InvariantResult[];
      hash?: string;
    };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function runInvariants(
  trace: Trace,
  checks: readonly InvariantCheck[],
  errors: ValidationError[],
): InvariantResult[] {
  const results: InvariantResult[] = [];
  for (const check of checks) {
    try {
      const result = check(trace);
      results.push(result);
      if (!result.ok) {
        errors.push({
          code: "invariant",
          message: `${result.name}: ${result.detail ?? "failed"}`,
        });
      }
    } catch (error) {
      const detail = errorMessage(error);
      results.push({ name: check.name, ok: false, detail });
      errors.push({
        code: "invariant",
        message: `${check.name}: ${detail}`,
      });
    }
  }
  return results;
}

export function validateTrace(
  input: unknown,
  checks: readonly InvariantCheck[] = [],
): ValidationResult {
  const parsed = traceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        code: "schema" as const,
        message: `${issue.path.join(".") || "<root>"}: ${issue.message}`,
      })),
      invariants: [],
    };
  }

  const trace = parsed.data;
  const errors: ValidationError[] = [];

  for (let index = 0; index < trace.events.length; index += 1) {
    const event = trace.events[index];
    if (event === undefined) {
      errors.push({
        code: "sequence",
        message: `missing event at index ${String(index)}`,
        seq: index,
      });
      continue;
    }
    if (event.seq !== index) {
      errors.push({
        code: "sequence",
        message: `event at index ${String(index)} has seq ${String(event.seq)}`,
        seq: index,
      });
    }
  }

  if (trace.summary.eventCount !== trace.events.length) {
    errors.push({
      code: "summary",
      message: `summary.eventCount is ${String(trace.summary.eventCount)}, expected ${String(trace.events.length)}`,
    });
  }

  let frames: TraceState[] = [];
  try {
    frames = replayStates(trace);
  } catch (error) {
    if (error instanceof ReplayError) {
      errors.push({
        code: "replay",
        message: error.message,
        seq: error.seq,
      });
    } else {
      errors.push({ code: "replay", message: errorMessage(error) });
    }
  }

  const finalFrame = frames[frames.length - 1];
  if (finalFrame !== undefined && !deepEqual(finalFrame, trace.finalState)) {
    errors.push({
      code: "final_state",
      message: "replayed final state does not match declared finalState",
    });
  }

  const invariants = runInvariants(trace, checks, errors);

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      invariants,
      hash: hashTrace(trace),
    };
  }

  return {
    ok: true,
    trace,
    hash: hashTrace(trace),
    invariants,
    frames,
  };
}

export function requireValidTrace(
  input: unknown,
  checks: readonly InvariantCheck[] = [],
): ValidatedTrace {
  const result = validateTrace(input, checks);
  if (!result.ok) {
    const detail = result.errors
      .map((error) => `${error.code}: ${error.message}`)
      .join("; ");
    throw new Error(`invalid trace: ${detail}`);
  }
  return result;
}
