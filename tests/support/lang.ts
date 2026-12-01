/**
 * Test-facing contract for src/lang (docs/vta-spec.md section 4).
 *
 * src/lang exposes `parse(source)` as a data result and `executeSource(source,
 * options)` for runs. Pack builtins and reducers are supplied explicitly, as the
 * Workbench does; this adapter wraps an execution result in the `Run` shape the
 * spec and pack oracles consume.
 */
import * as langNamespace from "../../src/lang/index";
import { runIdSync } from "../../src/vta/canonical";
import type { Pack } from "../../src/packs/types";
import type {
  BuiltinSpec,
  Reducer,
} from "../../src/packs/types";
import type {
  EventType,
  Failure,
  Input,
  Override,
  Run,
  RunStatus,
  State,
  TraceEvent,
} from "../../src/vta/types";
import { isNumberArray } from "./introspection";
import { pickFunction } from "./resolve";

export type ParseErrorData = {
  message: string;
  line: number;
  column: number;
};

export type ParseOutcome =
  | { ok: true; program: unknown }
  | { ok: false; error: ParseErrorData };

export type ParseProgram = (source: string) => ParseOutcome;

export type ExecuteOptions = {
  input?: Input;
  initialData?: State;
  overrides?: readonly Override[];
  rangeParams?: readonly [string, string] | null;
  builtins?: readonly BuiltinSpec[];
  reducers?: Readonly<Partial<Record<EventType, Reducer>>>;
  limits?: Record<string, number>;
};

export type ExecuteResult = {
  status: RunStatus;
  events: TraceEvent[];
  initial_state: State;
  final_state: State;
  summary: { event_count: number; steps: number };
  failure?: Failure | null;
};

export type ExecuteSource = (
  source: string,
  options?: ExecuteOptions,
) => ExecuteResult;

export type RunOptions = {
  /** Program id recorded as `Run.algo`; pack oracles judge by oracle class. */
  algo?: string;
  /** Supplies initState, builtins and reducers for the run. */
  pack?: Pack;
  overrides?: readonly Override[];
  rangeParams?: readonly [string, string] | null;
};

export const parseProgram = pickFunction<ParseProgram>(langNamespace, [
  "parseProgram",
  "parse",
]);

export const executeSource = pickFunction<ExecuteSource>(langNamespace, [
  "executeSource",
  "runProgram",
  "interpret",
  "run",
]);

/**
 * The arrays pack names its list `array` while the interpreter predeclares `n`
 * from `arr` or an explicit `n`. Bridge that field-name difference in the test
 * harness so pack programs receive the documented `n` (docs/HANDOFF.md).
 */
function withDerivedGlobals(pack: Pack | undefined, input: Input): Input {
  if (pack === undefined || typeof input["n"] === "number") {
    return input;
  }
  const world = pack.initState(input);
  for (const value of Object.values(world)) {
    if (isNumberArray(value)) {
      return { ...input, n: value.length };
    }
  }
  return input;
}

/** Runs TraceScript and returns a spec-shaped `Run` for oracles and tests. */
export function runProgram(
  source: string,
  input: Input,
  options: RunOptions = {},
): Run {
  const pack = options.pack;
  // The app validates pack inputs before running; do the same so oversized or
  // malformed inputs are rejected at the contract boundary.
  const shaped = pack === undefined ? input : pack.inputSchema.parse(input);
  const runInput = withDerivedGlobals(pack, shaped);
  const decisions = options.overrides?.filter(
    (override): override is Extract<Override, { kind: "decision" }> =>
      override.kind === "decision",
  );
  const executeOptions: ExecuteOptions = {
    input: runInput,
    rangeParams: options.rangeParams ?? null,
  };
  if (pack !== undefined) {
    executeOptions.initialData = pack.initState(runInput);
    executeOptions.builtins = pack.builtins;
    executeOptions.reducers = pack.reducers;
  }
  if (decisions !== undefined) {
    executeOptions.overrides = decisions;
  }
  const result = executeSource(source, executeOptions);
  const run: Run = {
    id: runIdSync(source, runInput, options.overrides ?? []),
    algo: options.algo ?? "",
    program: source,
    input: runInput,
    overrides: [...(options.overrides ?? [])],
    events: result.events,
    initial_state: result.initial_state,
    final_state: result.final_state,
    status: result.status,
    summary: result.summary,
  };
  if (result.failure !== undefined && result.failure !== null) {
    run.failure = result.failure;
  }
  return run;
}
