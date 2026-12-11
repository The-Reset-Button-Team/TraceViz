/**
 * Workbench run-session adapter.
 *
 * One place that turns the pure Phase 1/2 APIs into the small amount of state
 * the single screen needs: the run tree, the reference baseline, the current
 * challenger, trust labels, validation, divergence and check evidence.
 *
 * The UI never computes algorithm state; it reads `stateAt`, `narrate`,
 * `labelRun`, `explainFailure` and friends.
 */

import { parse, createInterpreter } from "../lang";
import type { ParseError, RunOptions as LangRunOptions } from "../lang";
import {
  PACKS,
  getPack,
  arraysPack,
  type Pack,
  type ProgramEntry,
  type Reducer,
} from "../packs";
import {
  CHECK_INPUT_COUNT,
  baselineRun,
  compareToBaseline,
  createRoot,
  executeRun,
  explainFailure,
  failureLabel,
  fork,
  labelRun,
  rerun,
  type CheckFailureKind,
  type CheckResult,
  type Edit,
  type ExplainedFailure,
  type ForkRunOptions,
  type RunLabelOptions,
  type RunTree,
} from "../fork";
import {
  canonicalJson,
  firstDivergence,
  registerReducer,
  replayEvents,
  validateRun,
  stateAt,
} from "../vta";
import type { Divergence } from "../vta";
import type {
  EventType,
  Input,
  Run,
  State,
  ValidationError,
  ValidationResult,
} from "../vta/types";
import {
  divergenceQuestion,
  goalForPack,
  gradePrediction,
  questionForEdit,
  type PredictionAnswer,
  type PredictionGrade,
  type PredictionQuestion,
} from "../learn";

export type InputParseResult =
  | { readonly ok: true; readonly input: Input }
  | { readonly ok: false; readonly message: string };

export type Session = {
  readonly pack: Pack;
  /** The shipped reference program this session is about. */
  readonly program: ProgramEntry;
  readonly source: string;
  readonly input: Input;
  readonly inputText: string;
  readonly tree: RunTree;
  readonly currentId: string;
  readonly baseline: Run;
  readonly checks: CheckResult | null;
  readonly checkCache: Readonly<Record<string, CheckResult>>;
  readonly label: string;
  readonly baselineLabel: string;
  readonly validation: ValidationResult;
  readonly baselineValidation: ValidationResult;
  readonly divergence: Divergence | null;
  readonly parseError: ParseError | null;
  readonly failure: ExplainedFailure | null;
  readonly statusNote: string;
};

export type ProgramChoice = {
  readonly packId: string;
  readonly packTitle: string;
  readonly program: ProgramEntry;
};

// ------------------------------------------------------------------ registry

let packDisposers: Array<() => void> = [];
let activePackId: string | null = null;

/**
 * `call`/`return` are view events in the Workbench: the recursion strip folds
 * them with `callStackAt`, and the interpreter's frame depth convention starts
 * user calls at depth 1. Core replay expects depth 0. Keeping them
 * state-neutral here lets `stateAt`, `firstDivergence` and the validator agree
 * with the run's final state.
 */
const viewOnlyReducer = (state: State): State => state;

function replayReducers(
  pack: Pack,
): Partial<Record<EventType, Reducer>> {
  const map: Partial<Record<EventType, Reducer>> = { ...pack.reducers };
  if (map.call === undefined) {
    map.call = viewOnlyReducer;
  }
  if (map.return === undefined) {
    map.return = viewOnlyReducer;
  }
  return map;
}

/**
 * Replay (`stateAt`, `firstDivergence`) reads the global reducer registry. A
 * pack run must install its reducers there so shared event names with
 * pack-specific payloads replay the pack's state shape.
 */
export function activatePackReplay(pack: Pack): void {
  if (activePackId === pack.id) {
    return;
  }
  for (const dispose of packDisposers) {
    dispose();
  }
  packDisposers = [];
  const reducers = replayReducers(pack);
  for (const type of Object.keys(reducers) as EventType[]) {
    const reducer = reducers[type];
    if (reducer !== undefined) {
      packDisposers.push(registerReducer(type, reducer));
    }
  }
  activePackId = pack.id;
}

// ------------------------------------------------------------------- helpers

export function resolvePack(packId: string): Pack {
  return getPack(packId) ?? arraysPack;
}

export function findProgram(
  pack: Pack,
  programId: string | undefined,
): ProgramEntry {
  const match =
    programId === undefined
      ? undefined
      : pack.programs.find((program) => program.id === programId);
  const program = match ?? pack.programs[0];
  if (program === undefined) {
    throw new Error(`pack '${pack.id}' has no programs`);
  }
  return program;
}

export function allProgramChoices(): ProgramChoice[] {
  const choices: ProgramChoice[] = [];
  for (const pack of PACKS) {
    for (const program of pack.programs) {
      choices.push({ packId: pack.id, packTitle: pack.title, program });
    }
  }
  return choices;
}

export function optionsFor(pack: Pack, program: ProgramEntry): ForkRunOptions {
  return {
    algo: program.id,
    pack,
    builtins: pack.builtins,
    reducers: pack.reducers,
    rangeParams: program.rangeParams ?? null,
    ...(pack.dataEdit === undefined ? {} : { dataEdit: pack.dataEdit }),
  };
}

function requireRun(tree: RunTree, runId: string): Run {
  const run = tree.runs[runId];
  if (run === undefined) {
    throw new Error(`run '${runId}' is missing from the tree`);
  }
  return run;
}

function newRunId(before: RunTree, after: RunTree): string {
  const fresh = after.order.find((runId) => before.runs[runId] === undefined);
  if (fresh !== undefined) {
    return fresh;
  }
  const last = after.order[after.order.length - 1];
  if (last !== undefined) {
    return last;
  }
  throw new Error("fork produced no run");
}

function parseErrorOf(source: string): ParseError | null {
  const parsed = parse(source);
  return parsed.ok ? null : parsed.error;
}

/**
 * A completed, tampered trace can pass status-only label folding. The
 * displayed run must never claim Reference/Passes when replay validation
 * rejects it (red-team E24-E26).
 */
function validationAwareLabel(
  label: string,
  validation: ValidationResult,
): string {
  if (validation.ok) {
    return label;
  }
  // Validation is evidence too: a replay/oracle failure must downgrade any
  // non-failure label, including the neutral "Not checked".
  if (
    label.startsWith("Fails:") ||
    label.startsWith("Error:") ||
    label.startsWith("Stopped:")
  ) {
    return label;
  }
  return failureLabel({
    code: validation.code,
    seq: validation.seq,
    expected: validation.expected,
    actual: validation.actual,
    message: validation.message,
  });
}

function packForProgram(program: ProgramEntry): Pack | undefined {
  return PACKS.find((pack) =>
    pack.programs.some(
      (entry) => entry.id === program.id || entry.source === program.source,
    ),
  );
}

function labelOf(
  run: Run,
  program: ProgramEntry,
  checks: CheckResult | null,
  validation: ValidationResult,
): string {
  const reference = run.program === program.source && run.overrides.length === 0;
  const options: RunLabelOptions = {
    ...(checks === null ? {} : { checks }),
    ...(reference ? { reference: true } : {}),
  };
  const base = labelRun(run, options);
  const labelled = validationAwareLabel(base, validation);
  if (labelled !== base) {
    return labelled;
  }
  // A data fork of the unchanged reference source has no source-level check
  // evidence. Say that plainly instead of "Passes checks (0 inputs)".
  if (
    checks === null &&
    !reference &&
    run.program === program.source &&
    validation.ok
  ) {
    return "Reference code, edited input";
  }
  if (checks !== null && checks.ok && checks.total === 0) {
    return "Not checked";
  }
  return labelled;
}

export function labelForRun(
  run: Run,
  program: ProgramEntry,
  pack?: Pack,
): string {
  const label = labelRun(run, {
    reference: run.program === program.source && run.overrides.length === 0,
  });
  const resolved = pack ?? packForProgram(program);
  if (resolved === undefined) {
    return label;
  }
  return validationAwareLabel(label, validationOf(run, resolved));
}

function failureFor(
  run: Run,
  checks: CheckResult | null,
): ExplainedFailure | null {
  if (checks !== null && !checks.ok) {
    return explainFailure(checks.error);
  }
  if (run.failure !== undefined) {
    return explainFailure(run.failure);
  }
  return null;
}

function validationOf(run: Run, pack: Pack): ValidationResult {
  const validation = validateRun(run, {
    oracle: pack.oracle,
    reducers: replayReducers(pack),
  });
  if (!validation.ok && validation.stage === "schema") {
    return fallbackValidation(run, run.input, pack, validation);
  }
  return validation;
}

const SORTING_PROGRAMS = new Set([
  "bubble_sort",
  "insertion_sort",
  "merge_sort",
  "quick_sort",
]);

/**
 * `arrays.generateInput` is non-decreasing so binary search has valid input.
 * Sorting checks need unsorted arrays, otherwise a compare-only program would
 * pass trivially. The shuffle is deterministic per seed.
 */
function checkPackFor(pack: Pack, program: ProgramEntry): Pack {
  if (!SORTING_PROGRAMS.has(program.id)) {
    return pack;
  }
  return {
    ...pack,
    generateInput(seed: number): Input {
      const input = pack.generateInput(seed);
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
    },
  };
}

/**
 * The v1.2 schema is strict about shared event payloads: stack/queue
 * `enqueue`/`dequeue` carry `{value}`, while the catalogue describes `{node}`,
 * and graph `push`/`pop` carry `{node}` while the catalogue describes
 * `{value}`. Reference runs from those packs still replay and pass their
 * oracle. Checks fall back to reducer replay plus the pack oracle rather than
 * claiming the code is wrong because of a payload-shape mismatch.
 */
function fallbackValidation(
  run: Run,
  input: Input,
  pack: Pack,
  schemaError: ValidationError,
): ValidationResult {
  const lastSeq = Math.max(0, run.events.length - 1);
  try {
    const frames = replayEvents(run.initial_state, run.events, {
      reducers: replayReducers(pack),
    });
    const final = frames[frames.length - 1] ?? run.initial_state;
    if (canonicalJson(final) !== canonicalJson(run.final_state)) {
      return {
        ok: false,
        stage: "replay",
        code: "final_state",
        message: "replayed final state does not match run.final_state",
        expected: run.final_state,
        actual: final,
        seq: lastSeq,
      };
    }
  } catch (error) {
    return {
      ok: false,
      stage: "replay",
      code: "replay_error",
      message: error instanceof Error ? error.message : schemaError.message,
      seq: schemaError.seq ?? lastSeq,
    };
  }

  const oracle = pack.oracle(input, run);
  if (oracle.ok) {
    return { ok: true };
  }
  return {
    ok: false,
    stage: "postconditions",
    code: oracle.code ?? "oracle_error",
    message: oracle.message ?? "the pack oracle rejected the run",
    seq: oracle.seq ?? lastSeq,
    ...(oracle.expected === undefined ? {} : { expected: oracle.expected }),
    ...(oracle.actual === undefined ? {} : { actual: oracle.actual }),
  };
}

function statusError(run: Run, kind: CheckFailureKind): ValidationError {
  if (kind === "limit") {
    return {
      ok: false,
      stage: "limits",
      code: run.failure?.code ?? "step_limit",
      message: run.failure?.message ?? "The run stopped at the step limit.",
      seq: run.failure?.seq ?? 0,
    };
  }
  return {
    ok: false,
    stage: "replay",
    code: run.failure?.code ?? "runtime_error",
    message: run.failure?.message ?? "The program stopped with a runtime error.",
    seq: run.failure?.seq ?? 0,
  };
}

/**
 * Check run with the pack's own builtins and reducers.
 *
 * `src/fork` exports `runChecks`, but its execution options currently carry
 * only the pack, not `pack.builtins`/`pack.reducers`; shared event names with
 * pack payloads then replay against the core reducer. Passing both here keeps
 * execution and validation on the same state shape.
 */
function checksForSource(
  pack: Pack,
  program: ProgramEntry,
  checkPack: Pack,
  source: string,
): CheckResult {
  const total = CHECK_INPUT_COUNT;
  const runOptions: ForkRunOptions = {
    pack: checkPack,
    algo: program.id,
    builtins: pack.builtins,
    reducers: pack.reducers,
    ...(program.rangeParams === undefined
      ? {}
      : { rangeParams: program.rangeParams }),
  };
  let passes = 0;

  for (let seed = 0; seed < total; seed += 1) {
    const input = checkPack.inputSchema.parse(checkPack.generateInput(seed));
    const run = executeRun(source, input, runOptions);
    const kind: CheckFailureKind | null =
      run.status === "limit" ? "limit" : run.status === "error" ? "error" : null;
    if (kind !== null) {
      return {
        ok: false,
        passes,
        total,
        kind,
        seed,
        input,
        run,
        error: statusError(run, kind),
        shrunk: null,
      };
    }
    let validation: ValidationResult = validateRun(run, {
      oracle: pack.oracle,
      reducers: replayReducers(pack),
    });
    if (!validation.ok && validation.stage === "schema") {
      validation = fallbackValidation(run, input, pack, validation);
    }
    if (!validation.ok) {
      // Postcondition failures carry no event index; anchor them at the last
      // observed event so the UI sentence and label name a real step.
      const error: ValidationError =
        validation.seq === undefined
          ? {
              ...validation,
              seq: Math.max(0, run.events.length - 1),
            }
          : validation;
      return {
        ok: false,
        passes,
        total,
        kind: "validation",
        seed,
        input,
        run,
        error,
        shrunk: null,
      };
    }
    passes += 1;
  }

  return { ok: true, passes, total };
}

function computeChecks(
  pack: Pack,
  program: ProgramEntry,
  cache: Readonly<Record<string, CheckResult>>,
  source: string,
): { readonly checks: CheckResult | null; readonly cache: Record<string, CheckResult> } {
  if (source === program.source) {
    return { checks: null, cache: { ...cache } };
  }
  const cached = cache[source];
  if (cached !== undefined) {
    return { checks: cached, cache: { ...cache } };
  }
  const result = checksForSource(
    pack,
    program,
    checkPackFor(pack, program),
    source,
  );
  return {
    checks: result,
    cache: { ...cache, [source]: result },
  };
}

function checksFor(
  session: Session,
  source: string,
): { readonly checks: CheckResult | null; readonly cache: Record<string, CheckResult> } {
  return computeChecks(session.pack, session.program, session.checkCache, source);
}

function makeSession(args: {
  readonly pack: Pack;
  readonly program: ProgramEntry;
  readonly tree: RunTree;
  readonly currentId: string;
  readonly baseline: Run;
  readonly checks: CheckResult | null;
  readonly checkCache: Record<string, CheckResult>;
  readonly parseError: ParseError | null;
  readonly statusNote: string;
}): Session {
  const { pack, program, tree, currentId, baseline, checks, statusNote } = args;
  activatePackReplay(pack);
  const challenger = requireRun(tree, currentId);
  // Validate before labelling: a completed-but-tampered run must not keep a
  // Reference/Passes claim (red-team E24-E26).
  const validation = validationOf(challenger, pack);
  const baselineValidation = validationOf(baseline, pack);
  return {
    pack,
    program,
    source: challenger.program,
    input: challenger.input,
    inputText: inputTextFor(pack.id, challenger.input),
    tree,
    currentId,
    baseline,
    checks,
    checkCache: args.checkCache,
    label: labelOf(challenger, program, checks, validation),
    baselineLabel: validationAwareLabel(
      labelRun(baseline, { reference: true }),
      baselineValidation,
    ),
    validation,
    baselineValidation,
    divergence: compareToBaseline(challenger, baseline),
    parseError: args.parseError,
    failure: failureFor(challenger, checks),
    statusNote,
  };
}

// -------------------------------------------------------------- input shapes

function parseNumberList(text: string): number[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return [];
  }
  return trimmed.split(",").map((piece) => {
    const value = Number(piece.trim());
    if (!Number.isFinite(value)) {
      throw new Error(`'${piece.trim()}' is not a number`);
    }
    return value;
  });
}

function sectionMap(text: string): Record<string, string> {
  const sections: Record<string, string> = {};
  const knownKeys = new Set([
    "nodes",
    "edges",
    "start",
    "target",
    "value",
    "index",
    "values",
    "arr",
  ]);
  for (const raw of text.split("|")) {
    const piece = raw.trim();
    if (piece.length === 0) {
      continue;
    }
    if (knownKeys.has(piece.toLowerCase())) {
      sections[piece.toLowerCase()] = "";
      continue;
    }
    const match = /^([a-z_]+)\s+(.*)$/i.exec(piece);
    if (match === null) {
      const key = piece.includes(",") ? "values" : piece;
      sections[key] = piece;
      continue;
    }
    const key = match[1];
    const value = match[2];
    if (key === undefined || value === undefined) {
      continue;
    }
    sections[key.toLowerCase()] = value;
  }
  return sections;
}

function parseIndex(text: string | undefined): number | undefined {
  if (text === undefined) {
    return undefined;
  }
  const value = Number(text.trim());
  if (!Number.isInteger(value)) {
    throw new Error("index must be an integer");
  }
  return value;
}

function parseGraphEdges(text: string | undefined): [string, string][] {
  if (text === undefined || text.trim().length === 0) {
    return [];
  }
  return text.split(",").map((raw) => {
    const match = /^\s*([A-Za-z0-9_]+)\s*(?:->|>)\s*([A-Za-z0-9_]+)\s*$/.exec(
      raw,
    );
    if (match === null) {
      throw new Error(`'${raw.trim()}' is not an edge (use A>B)`);
    }
    const from = match[1];
    const to = match[2];
    if (from === undefined || to === undefined) {
      throw new Error(`'${raw.trim()}' is not an edge (use A>B)`);
    }
    return [from, to];
  });
}

/** Human-readable, editable input text for the top bar. */
export function inputTextFor(packId: string, input: Input): string {
  switch (packId) {
    case "arrays": {
      const arr = input["arr"] ?? input["array"];
      const values = Array.isArray(arr) ? arr.join(", ") : "";
      return input["target"] === undefined
        ? values
        : `${values} | target ${String(input["target"])}`;
    }
    case "linked_list": {
      const values = Array.isArray(input["values"])
        ? input["values"].join(", ")
        : "";
      const parts = [values];
      if (input["value"] !== undefined) {
        parts.push(`value ${String(input["value"])}`);
      }
      if (input["index"] !== undefined) {
        parts.push(`index ${String(input["index"])}`);
      }
      return parts.join(" | ");
    }
    case "stack_queue": {
      const arr = input["arr"] ?? input["values"];
      return Array.isArray(arr) ? arr.join(", ") : "";
    }
    case "graph": {
      const nodes = Array.isArray(input["nodes"]) ? input["nodes"].join(", ") : "";
      const edges = Array.isArray(input["edges"])
        ? input["edges"]
            .flatMap((edge) =>
              Array.isArray(edge) && edge.length >= 2
                ? [`${String(edge[0])}>${String(edge[1])}`]
                : [],
            )
            .join(", ")
        : "";
      return `nodes ${nodes} | edges ${edges} | start ${String(
        input["start"] ?? "",
      )}`;
    }
    case "os_scheduling": {
      const processes = Array.isArray(input["processes"])
        ? input["processes"].flatMap((entry) => {
            if (entry === null || typeof entry !== "object") {
              return [];
            }
            const record = entry as Record<string, unknown>;
            return [
              `${String(record["id"] ?? "")} ${String(
                record["arrival"] ?? "",
              )} ${String(record["burst"] ?? "")} ${String(
                record["priority"] ?? 0,
              )}`,
            ];
          })
        : [];
      return `${processes.join(", ")} | quantum ${String(
        input["quantum"] ?? "",
      )}`;
    }
    case "page_replacement": {
      const references = Array.isArray(input["references"])
        ? input["references"].join(", ")
        : "";
      return `frames ${String(input["frames"] ?? "")} | refs ${references}`;
    }
    case "btree": {
      const keys = Array.isArray(input["keys"]) ? input["keys"].join(", ") : "";
      const parts = [`keys ${keys}`];
      if (input["target"] !== undefined) {
        parts.push(`target ${String(input["target"])}`);
      }
      if (input["insert"] !== undefined) {
        parts.push(`insert ${String(input["insert"])}`);
      }
      return parts.join(" | ");
    }
    case "concurrency":
      return `x ${String(input["x"] ?? "")} | y ${String(input["y"] ?? "")}`;
    default:
      return JSON.stringify(input);
  }
}

export function parseInputText(
  pack: Pack,
  text: string,
  fallback: Input,
): InputParseResult {
  try {
    let candidate: Input;
    switch (pack.id) {
      case "arrays": {
        const sections = sectionMap(text);
        const values = parseNumberList(
          sections["values"] ?? sections["arr"] ?? text.split("|")[0] ?? "",
        );
        const targetText = sections["target"];
        const parsed: Input = { arr: values };
        if (targetText !== undefined) {
          const target = Number(targetText.trim());
          if (!Number.isFinite(target)) {
            throw new Error("target must be a number");
          }
          parsed["target"] = target;
        } else if (typeof fallback["target"] === "number") {
          parsed["target"] = fallback["target"];
        }
        candidate = parsed;
        break;
      }
      case "linked_list": {
        const sections = sectionMap(text);
        const values = parseNumberList(
          sections["values"] ?? text.split("|")[0] ?? "",
        );
        const parsed: Input = {
          values,
          ...(fallback["value"] === undefined
            ? {}
            : { value: fallback["value"] }),
          ...(fallback["index"] === undefined
            ? {}
            : { index: fallback["index"] }),
        };
        if (sections["value"] !== undefined) {
          const value = Number(sections["value"].trim());
          if (!Number.isFinite(value)) {
            throw new Error("value must be a number");
          }
          parsed["value"] = value;
        }
        if (sections["index"] !== undefined) {
          parsed["index"] = parseIndex(sections["index"]);
        }
        candidate = parsed;
        break;
      }
      case "stack_queue": {
        const sections = sectionMap(text);
        candidate = {
          arr: parseNumberList(
            sections["arr"] ?? sections["values"] ?? text.split("|")[0] ?? "",
          ),
        };
        break;
      }
      case "graph": {
        const sections = sectionMap(text);
        const nodes = (sections["nodes"] ?? "")
          .split(",")
          .map((node) => node.trim())
          .filter((node) => node.length > 0);
        candidate = {
          nodes,
          edges: parseGraphEdges(sections["edges"]),
          start: (sections["start"] ?? "").trim(),
        };
        break;
      }
      case "os_scheduling": {
        const [processPart = "", metaPart = ""] = text.split("|");
        const processes = processPart
          .split(",")
          .map((piece) => piece.trim())
          .filter((piece) => piece.length > 0)
          .map((piece) => {
            const match = /^(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+))?$/.exec(
              piece,
            );
            if (match === null) {
              throw new Error(
                `'${piece}' is not a process (use id arrival burst priority)`,
              );
            }
            return {
              id: Number(match[1]),
              arrival: Number(match[2]),
              burst: Number(match[3]),
              priority: match[4] === undefined ? 0 : Number(match[4]),
            };
          });
        const quantumMatch = /quantum\s+(\d+)/i.exec(metaPart);
        const quantum = quantumMatch === null ? 2 : Number(quantumMatch[1]);
        candidate = { processes, quantum };
        break;
      }
      case "page_replacement": {
        const framesMatch = /frames\s+(\d+)/i.exec(text);
        if (framesMatch === null) {
          throw new Error("input needs frames <n>");
        }
        const refsMatch = /(?:refs|references)\s+([\d,\s]+)/i.exec(text);
        const references = (refsMatch?.[1] ?? "")
          .split(",")
          .map((piece) => piece.trim())
          .filter((piece) => piece.length > 0)
          .map((piece) => Number(piece));
        candidate = {
          frames: Number(framesMatch[1]),
          references,
        };
        break;
      }
      case "btree": {
        const keysMatch = /keys\s+([\d,\s]+)/i.exec(text);
        if (keysMatch === null) {
          throw new Error("input needs keys <values>");
        }
        const keys = (keysMatch[1] ?? "")
          .split(",")
          .map((piece) => piece.trim())
          .filter((piece) => piece.length > 0)
          .map((piece) => Number(piece));
        const targetMatch = /target\s+(-?\d+)/i.exec(text);
        const insertMatch = /insert\s+(-?\d+)/i.exec(text);
        candidate = {
          keys,
          ...(targetMatch === null
            ? {}
            : { target: Number(targetMatch[1]) }),
          ...(insertMatch === null
            ? {}
            : { insert: Number(insertMatch[1]) }),
        };
        break;
      }
      case "concurrency": {
        const sections = sectionMap(text);
        candidate = {
          x: Number((sections["x"] ?? "0").trim()),
          y: Number((sections["y"] ?? "0").trim()),
        };
        break;
      }
      default: {
        const parsed: unknown = JSON.parse(text);
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("input must be a JSON object");
        }
        candidate = parsed as Input;
      }
    }
    return { ok: true, input: pack.inputSchema.parse(candidate) };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "input is not valid",
    };
  }
}

/** A deterministic, interesting example input for every shipped program. */
export function exampleInput(pack: Pack, program: ProgramEntry): Input {
  switch (pack.id) {
    case "arrays":
      return program.id === "binary_search"
        ? { arr: [1, 3, 5, 7, 9, 11], target: 7 }
        : { arr: [5, 1, 4, 2, 8, 3] };
    case "linked_list":
      return { values: [3, 1, 4, 2], value: 5, index: 1 };
    case "stack_queue":
      return { arr: [3, 1, 4, 2] };
    case "graph":
      return {
        nodes: ["A", "B", "C", "D"],
        edges: [
          ["A", "B"],
          ["A", "C"],
          ["B", "D"],
          ["C", "D"],
        ],
        start: "A",
      };
    case "os_scheduling":
      return {
        processes: [
          { id: 1, arrival: 0, burst: 4, priority: 2 },
          { id: 2, arrival: 1, burst: 3, priority: 1 },
          { id: 3, arrival: 2, burst: 1, priority: 3 },
        ],
        quantum: 2,
      };
    case "page_replacement":
      return {
        frames: 3,
        references: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
      };
    case "btree":
      return {
        keys: [10, 20, 30, 40, 50, 60, 70],
        target: 30,
        insert: 25,
      };
    case "concurrency":
      return { x: 10, y: 20 };
    default:
      return pack.generateInput(7);
  }
}

// ------------------------------------------------------------------ sessions

export type CreateSessionArgs = {
  readonly packId: string;
  readonly programId?: string | undefined;
  readonly source?: string | undefined;
  readonly input?: Input | undefined;
  readonly statusNote?: string | undefined;
};

export function createSession(args: CreateSessionArgs): Session {
  const pack = resolvePack(args.packId);
  const program = findProgram(pack, args.programId);
  const source = args.source ?? program.source;
  const input = args.input ?? exampleInput(pack, program);
  activatePackReplay(pack);
  const tree = createRoot(source, input, optionsFor(pack, program));
  const root = requireRun(tree, tree.rootId);
  const checked = computeChecks(pack, program, {}, source);
  const checks = checked.checks;
  const cache = checked.cache;
  const baseline =
    source === program.source && root.overrides.length === 0
      ? root
      : baselineRun(root, program, optionsFor(pack, program));
  return makeSession({
    pack,
    program,
    tree,
    currentId: root.id,
    baseline,
    checks,
    checkCache: cache,
    parseError: parseErrorOf(source),
    statusNote: args.statusNote ?? "",
  });
}

/** Run edited source as a code fork of the current branch. */
export function runSource(session: Session, source: string): Session {
  const parsed = parse(source);
  if (!parsed.ok) {
    return { ...session, source, parseError: parsed.error };
  }
  activatePackReplay(session.pack);
  const tree = rerun(session.tree, session.currentId, source);
  const currentId = newRunId(session.tree, tree);
  const challenger = requireRun(tree, currentId);
  const checked = checksFor(session, source);
  const baseline = baselineRun(
    challenger,
    session.program,
    optionsFor(session.pack, session.program),
  );
  return makeSession({
    pack: session.pack,
    program: session.program,
    tree,
    currentId,
    baseline,
    checks: checked.checks,
    checkCache: checked.cache,
    parseError: null,
    statusNote: session.statusNote,
  });
}

/** Fork the current branch at `seq` (an event index) with one edit. */
export function forkSession(session: Session, seq: number, edit: Edit): Session {
  activatePackReplay(session.pack);
  const parent = requireRun(session.tree, session.currentId);
  const tree = fork(session.tree, session.currentId, seq, edit);
  const currentId = newRunId(session.tree, tree);
  const challenger = requireRun(tree, currentId);
  const checked = checksFor(session, challenger.program);
  // A data edit changes the premise, so the useful baseline is the run before
  // the edit. Code and decision forks keep the reference program as baseline.
  const baseline =
    edit.kind === "data"
      ? parent
      : baselineRun(
          challenger,
          session.program,
          optionsFor(session.pack, session.program),
        );
  return makeSession({
    pack: session.pack,
    program: session.program,
    tree,
    currentId,
    baseline,
    checks: checked.checks,
    checkCache: checked.cache,
    parseError: session.parseError,
    statusNote: session.statusNote,
  });
}

/** Select one of the live runs in the tree as the challenger lane. */
export function selectRun(session: Session, runId: string): Session {
  const challenger = requireRun(session.tree, runId);
  const checked = checksFor(session, challenger.program);
  const parent =
    challenger.parent === undefined
      ? undefined
      : session.tree.runs[challenger.parent.runId];
  const hasDataEdit = challenger.overrides.some(
    (override) => override.kind === "data",
  );
  const baseline =
    hasDataEdit && parent !== undefined
      ? parent
      : baselineRun(
          challenger,
          session.program,
          optionsFor(session.pack, session.program),
        );
  return makeSession({
    pack: session.pack,
    program: session.program,
    tree: session.tree,
    currentId: runId,
    baseline,
    checks: checked.checks,
    checkCache: checked.cache,
    parseError: parseErrorOf(challenger.program),
    statusNote: session.statusNote,
  });
}

/** Rebuild the session on a new input and/or program source. */
export function withInput(
  session: Session,
  input: Input,
  source: string,
): Session {
  return createSession({
    packId: session.pack.id,
    programId: session.program.id,
    source,
    input,
    statusNote: session.statusNote,
  });
}

// --------------------------------------------------------------- fork inputs

export type DataTarget = {
  readonly array: readonly number[];
  readonly index: number;
  readonly value: number;
  /** Optional human labels for pack-specific values (burst, reference, key…). */
  readonly labels?: readonly string[];
};

/** The numeric array a "Change a value" fork can edit, from replay state. */
export function dataTargetFor(
  session: Session,
  cursor: number,
): DataTarget | null {
  const run = requireRun(session.tree, session.currentId);
  const spec = session.pack.dataEdit;
  if (spec !== undefined && session.pack.id !== "arrays") {
    const values = spec.values(run.input);
    if (values.length === 0) {
      return null;
    }
    const first = values[0];
    return {
      array: values,
      index: 0,
      value: typeof first === "number" ? first : 0,
      ...(spec.labels === undefined
        ? {}
        : { labels: spec.labels(run.input) }),
    };
  }
  const raw = run.input["arr"] ?? run.input["array"];
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }
  const state = stateAt(run, cursor);
  const stateArray = numericArrayOf(state);
  const values = stateArray ?? raw;
  if (!Array.isArray(values) || values.length === 0) {
    return null;
  }
  const first = values[0];
  const value = typeof first === "number" && Number.isFinite(first) ? first : 0;
  return { array: values as readonly number[], index: 0, value };
}

function numericArrayOf(state: State): number[] | null {
  for (const key of ["array", "arr"]) {
    const value = state[key];
    if (Array.isArray(value)) {
      return value as number[];
    }
  }
  return null;
}

export type DecisionTarget = {
  readonly eventIndex: number;
  readonly eventType: EventType;
  readonly original: number | boolean;
  readonly atBuiltinCall: number;
  readonly returnValue: number | boolean;
};

function flip(value: number | boolean): number | boolean {
  if (typeof value === "boolean") {
    return !value;
  }
  return value > 0 ? -1 : 1;
}

function langOptionsForRun(session: Session, run: Run): LangRunOptions {
  const setup = session.tree.setups[run.id];
  const options: {
    input: Input;
    initialData?: State;
    overrides?: readonly Extract<Run["overrides"][number], { kind: "decision" }>[];
    rangeParams?: readonly [string, string] | null;
    limits?: Partial<NonNullable<LangRunOptions["limits"]>>;
    builtins?: NonNullable<LangRunOptions["builtins"]>;
    reducers?: NonNullable<LangRunOptions["reducers"]>;
  } = { input: run.input };
  if (setup !== undefined) {
    if (setup.pack !== undefined) {
      options.initialData = setup.pack.initState(run.input);
    }
    if (setup.builtins !== undefined) {
      options.builtins = setup.builtins;
    }
    if (setup.reducers !== undefined) {
      options.reducers = setup.reducers;
    }
    options.rangeParams = setup.rangeParams;
    if (setup.limits !== undefined) {
      options.limits = setup.limits;
    }
  }
  const decisions = run.overrides.filter(
    (override): override is Extract<typeof override, { kind: "decision" }> =>
      override.kind === "decision",
  );
  if (decisions.length > 0) {
    options.overrides = decisions;
  }
  return options;
}

/** The built-in call index that emitted the event at `eventIndex`. */
function builtinCallIndex(session: Session, run: Run, eventIndex: number): number | null {
  const parsed = parse(run.program);
  if (!parsed.ok) {
    return null;
  }
  const interpreter = createInterpreter(
    parsed.program,
    langOptionsForRun(session, run),
  );
  let guard = 0;
  while (
    interpreter.getState().status === "running" &&
    interpreter.getState().events.length < eventIndex + 1 &&
    guard < 100_000
  ) {
    interpreter.tick();
    guard += 1;
  }
  const state = interpreter.getState();
  if (state.events.length < eventIndex + 1 || state.builtinCalls <= 0) {
    return null;
  }
  return state.builtinCalls - 1;
}

/** A decision (compare/probe/discover) available at the current step. */
export function decisionTargetFor(
  session: Session,
  cursor: number,
): DecisionTarget | null {
  if (cursor <= 0) {
    return null;
  }
  const eventIndex = cursor - 1;
  const run = requireRun(session.tree, session.currentId);
  const event = run.events[eventIndex];
  if (event === undefined) {
    return null;
  }
  if (event.type === "found" && session.pack.id === "page_replacement") {
    const original = event.payload["index"];
    const frames = run.input["frames"];
    if (
      typeof original !== "number" ||
      !Number.isInteger(original) ||
      typeof frames !== "number" ||
      !Number.isInteger(frames) ||
      frames < 1
    ) {
      return null;
    }
    const atBuiltinCall = builtinCallIndex(session, run, eventIndex);
    if (atBuiltinCall === null) {
      return null;
    }
    return {
      eventIndex,
      eventType: "found",
      original,
      atBuiltinCall,
      returnValue: (original + 1) % frames,
    };
  }
  if (
    event.type !== "compare" &&
    event.type !== "probe" &&
    event.type !== "discover"
  ) {
    return null;
  }
  const result = event.payload["result"];
  if (typeof result !== "number" && typeof result !== "boolean") {
    return null;
  }
  const atBuiltinCall = builtinCallIndex(session, run, eventIndex);
  if (atBuiltinCall === null) {
    return null;
  }
  return {
    eventIndex,
    eventType: event.type,
    original: result,
    atBuiltinCall,
    returnValue: flip(result),
  };
}

/**
 * The one-line prediction prompt shown before a fork runs. A data edit asks
 * the pack's own goal ("Will it still sort?"), not a generic outcome. A
 * shipped program id resolves more precisely than its pack (binary search asks
 * the search goal, not the array pack's sort goal).
 */
export function predictionQuestionFor(
  editKind: Edit["kind"],
  packId: string,
  programId?: string,
): PredictionQuestion {
  if (editKind === "data") {
    const programGoal = programId === undefined ? "generic" : goalForPack(programId);
    return questionForEdit(
      "data",
      programGoal === "generic" ? goalForPack(packId) : programGoal,
    );
  }
  return divergenceQuestion();
}

/**
 * Grade a fork prediction. Outcome answers are judged by the pack oracle on
 * the displayed challenger run (`Session.validation`), so "still sort" means
 * the result really sorts, not merely that the program finished.
 */
export function gradeForkPrediction(
  question: PredictionQuestion,
  answer: PredictionAnswer,
  session: Session,
): PredictionGrade {
  const challenger = currentRun(session);
  if (question.kind === "divergence") {
    return gradePrediction(question, answer, session.baseline, challenger);
  }
  const actual = session.validation.ok;
  return {
    question,
    predicted: answer,
    actual,
    correct: typeof answer === "boolean" && answer === actual,
  };
}

/** Compact one-line input for a failure banner. */
export function compactInput(pack: Pack, input: Input): string {
  return inputTextFor(pack.id, input);
}

/** Current event for the narration bar and the editor step marker. */
export function eventForCursor(
  session: Session,
  cursor: number,
): { readonly event: Run["events"][number]; readonly lane: "baseline" | "challenger" } | null {
  const challenger = requireRun(session.tree, session.currentId);
  const challengerEvent =
    cursor > 0 ? challenger.events[cursor - 1] : undefined;
  if (challengerEvent !== undefined) {
    return { event: challengerEvent, lane: "challenger" };
  }
  const baselineEvent = cursor > 0 ? session.baseline.events[cursor - 1] : undefined;
  if (baselineEvent !== undefined) {
    return { event: baselineEvent, lane: "baseline" };
  }
  return null;
}

/** Truthful narration; reference line notes only apply to reference source. */
export function narrationNotes(session: Session): Readonly<Record<number, string>> {
  const run = requireRun(session.tree, session.currentId);
  return run.program === session.program.source ? session.program.notes : {};
}

/** Max event count across the two lanes, used by the shared cursor. */
export function laneEventCount(session: Session): number {
  const challenger = requireRun(session.tree, session.currentId);
  return Math.max(challenger.events.length, session.baseline.events.length);
}

/** First divergence as an event index for the timeline marker. */
export function divergenceSeq(session: Session): number | null {
  return session.divergence === null ? null : session.divergence.seq;
}

/** Split point: the step the current branch forked at, when it has a parent. */
export function splitSeq(session: Session): number | null {
  const run = requireRun(session.tree, session.currentId);
  return run.parent === undefined ? null : run.parent.seq;
}

export function currentRun(session: Session): Run {
  return requireRun(session.tree, session.currentId);
}

export function runsInOrder(session: Session): Run[] {
  return session.tree.order.flatMap((runId) => {
    const run = session.tree.runs[runId];
    return run === undefined ? [] : [run];
  });
}

export function isRootRun(session: Session, run: Run): boolean {
  return run.id === session.tree.rootId;
}

export { firstDivergence };
