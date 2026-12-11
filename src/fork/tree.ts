/**
 * Run tree: immutable runs linked by `parent = { runId, seq }` (docs/vta-spec.md
 * sections 1, 2 and 6).
 *
 * Every fork produces a brand-new `Run`; the parent run object and its events
 * are never mutated. A `RunTree` is a value: `fork`, `rerun` and `pinRun`
 * return a new tree, and pruning only removes entries from the returned copy.
 *
 * Fork mechanics:
 *   - data:     reuse the parent prefix up to the nearest checkpoint at or
 *               before `seq`, apply the edit to that checkpoint world (both
 *               `array`/`arr` aliases), encode it as a `write` event, then
 *               resume. The edit is also materialised into the run input so
 *               run identity and the baseline lane use the edited premise.
 *               A checkpoint-0 fork is still a fresh run on the edited input.
 *   - decision: override one built-in call result through the interpreter's
 *               `overrides`, resuming from the interpreter state captured just
 *               before that call.
 *   - code:     new program text, restart from step 0, input held fixed (data
 *               overrides materialised; decision overrides dropped).
 *
 * The tree keeps the interpreter setup for each run (`setups`) so a fork can
 * resume with the same pack builtins/reducers without the caller repeating
 * them. `setups` is runtime data, not part of the serialised `Run`.
 */

import {
  createInterpreter,
  executeSource,
  parse,
  resumeInterpreter,
} from "../lang";
import type {
  DecisionOverride,
  Interpreter,
  InterpreterResult,
  InterpreterState,
  Limits,
  Program,
  RunOptions as LangRunOptions,
} from "../lang";
import type {
  BuiltinSpec,
  DataEditSpec,
  Pack,
  ProgramEntry,
  Reducer,
} from "../packs/types";
import type {
  EventType,
  Input,
  Override,
  Run,
  State,
  TraceEvent,
} from "../vta/types";
import { CHECKPOINT_INTERVAL, runIdSync } from "../vta";

/** Max live fork branches; the root is the trunk, so it does not count. */
export const MAX_LIVE_BRANCHES = 4;

/** Options carried into root creation and kept for later forks. */
export type ForkRunOptions = {
  /** Program id recorded as `Run.algo`; pack oracles judge by this class. */
  readonly algo?: string;
  /** Supplies initState, builtins, reducers and the program catalogue. */
  readonly pack?: Pack;
  /** Explicit overrides recorded on the root run. */
  readonly overrides?: readonly Override[];
  readonly builtins?: readonly BuiltinSpec[];
  readonly reducers?: Partial<Record<EventType, Reducer>>;
  readonly rangeParams?: readonly [string, string] | null;
  readonly limits?: Partial<Limits>;
  /** Pack-specific "change a value" adapter (non-array packs). */
  readonly dataEdit?: DataEditSpec;
};

/** The interpreter-facing setup retained per run so forks can resume. */
export type RunSetup = {
  readonly algo: string;
  readonly pack?: Pack;
  readonly builtins?: readonly BuiltinSpec[];
  readonly reducers?: Partial<Record<EventType, Reducer>>;
  readonly rangeParams: readonly [string, string] | null;
  readonly limits?: Partial<Limits>;
  readonly dataEdit?: DataEditSpec;
};

/** A branch edit. `seq` comes from the `fork` call, except decision/code. */
export type Edit =
  | { readonly kind: "data"; readonly index: number; readonly value: number }
  | {
      readonly kind: "decision";
      readonly atBuiltinCall: number;
      readonly returnValue: number | boolean;
    }
  | { readonly kind: "code"; readonly program: string };

/**
 * Runtime run tree. Structurally a superset of the vta `RunTree` contract
 * (`runs` + `rootId`); `pinned`, `order` and `setups` are fork-lane metadata.
 */
export type RunTree = {
  readonly runs: Record<string, Run>;
  readonly rootId: string;
  /** Run ids pinned against pruning, in insertion order. */
  readonly pinned: readonly string[];
  /** Live run ids in insertion order (oldest first), used by pruning. */
  readonly order: readonly string[];
  /** Interpreter setup per run id (not serialised into a Run). */
  readonly setups: Record<string, RunSetup>;
};

// ---------------------------------------------------------------------- setup

function matchingEntry(
  pack: Pack | undefined,
  algo: string,
  program: string,
): ProgramEntry | undefined {
  if (pack === undefined) {
    return undefined;
  }
  return (
    pack.programs.find((entry) => entry.id === algo && entry.source === program) ??
    pack.programs.find((entry) => entry.source === program) ??
    pack.programs.find((entry) => entry.id === algo)
  );
}

function resolveAlgo(program: string, options: ForkRunOptions): string {
  if (options.algo !== undefined && options.algo !== "") {
    return options.algo;
  }
  const pack = options.pack;
  if (pack !== undefined) {
    const bySource = pack.programs.find((entry) => entry.source === program);
    if (bySource !== undefined) {
      return bySource.id;
    }
    const first = pack.programs[0];
    if (first !== undefined) {
      return first.id;
    }
    return pack.id;
  }
  return "custom";
}

function setupFrom(program: string, options: ForkRunOptions): RunSetup {
  const algo = resolveAlgo(program, options);
  const entry = matchingEntry(options.pack, algo, program);
  const rangeParams: readonly [string, string] | null =
    options.rangeParams !== undefined
      ? options.rangeParams
      : entry?.rangeParams ?? null;
  const setup: {
    algo: string;
    pack?: Pack;
    builtins?: readonly BuiltinSpec[];
    reducers?: Partial<Record<EventType, Reducer>>;
    rangeParams: readonly [string, string] | null;
    limits?: Partial<Limits>;
    dataEdit?: DataEditSpec;
  } = { algo, rangeParams };
  if (options.pack !== undefined) {
    setup.pack = options.pack;
  }
  if (options.builtins !== undefined) {
    setup.builtins = options.builtins;
  }
  if (options.reducers !== undefined) {
    setup.reducers = options.reducers;
  }
  if (options.limits !== undefined) {
    setup.limits = options.limits;
  }
  if (options.dataEdit !== undefined) {
    setup.dataEdit = options.dataEdit;
  }
  return setup;
}

function decisionOverrides(
  overrides: readonly Override[],
): DecisionOverride[] {
  return overrides.filter(
    (override): override is DecisionOverride => override.kind === "decision",
  );
}

function buildLangOptions(
  setup: RunSetup,
  input: Input,
  overrides: readonly DecisionOverride[],
): LangRunOptions {
  // Local mutable shape; `LangRunOptions` fields are readonly by contract.
  const options: {
    input: Input;
    initialData?: State;
    overrides?: readonly DecisionOverride[];
    rangeParams?: readonly [string, string] | null;
    limits?: Partial<Limits>;
    builtins?: readonly BuiltinSpec[];
    reducers?: Partial<Record<EventType, Reducer>>;
  } = { input };
  if (setup.pack !== undefined) {
    options.initialData = setup.pack.initState(input);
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
  if (overrides.length > 0) {
    options.overrides = overrides;
  }
  return options;
}

function shapeInput(setup: RunSetup, input: Input): Input {
  return setup.pack === undefined ? input : setup.pack.inputSchema.parse(input);
}

// ----------------------------------------------------------------------- data

/** Keys that may hold the edited numeric array. `arr` wins over `array`. */
function numericArrayKeys(input: Input): string[] {
  const keys: string[] = [];
  if (Array.isArray(input["arr"])) {
    keys.push("arr");
  }
  if (Array.isArray(input["array"])) {
    keys.push("array");
  }
  return keys;
}

/** Change one value in the run input. Returns a new input; never mutates. */
export function applyDataEdit(
  input: Input,
  index: number,
  value: number,
): Input {
  if (!Number.isInteger(index) || index < 0) {
    throw new Error("data edit: index must be a non-negative integer");
  }
  if (!Number.isFinite(value)) {
    throw new Error("data edit: value must be a finite number");
  }
  const keys = numericArrayKeys(input);
  if (keys.length === 0) {
    throw new Error(
      "data edit: input has no numeric array under 'arr' or 'array'",
    );
  }
  const next: Input = { ...input };
  for (const key of keys) {
    const array = input[key];
    if (!Array.isArray(array)) {
      continue;
    }
    if (index >= array.length) {
      throw new Error(
        `data edit: index ${String(index)} is outside the array of length ${String(
          array.length,
        )}`,
      );
    }
    const edited = [...array];
    edited[index] = value;
    next[key] = edited;
  }
  return next;
}

/** Apply every `data` override in order. Other override kinds are skipped. */
export function applyDataOverrides(
  input: Input,
  overrides: readonly Override[],
): Input {
  let current = input;
  for (const override of overrides) {
    if (override.kind === "data") {
      current = applyDataEdit(current, override.index, override.value);
    }
  }
  return current;
}

// ------------------------------------------------------------------ execution

function parseOrThrow(source: string): Program {
  const parsed = parse(source);
  if (!parsed.ok) {
    throw new Error(
      `Line ${String(parsed.error.line)}, column ${String(
        parsed.error.column,
      )}: ${parsed.error.message}`,
    );
  }
  return parsed.program;
}

function toRun(args: {
  program: string;
  input: Input;
  algo: string;
  overrides: readonly Override[];
  result: InterpreterResult;
  parent?: { runId: string; seq: number };
}): Run {
  const run: Run = {
    id: runIdSync(args.program, args.input, args.overrides),
    algo: args.algo,
    program: args.program,
    input: args.input,
    overrides: [...args.overrides],
    events: [...args.result.events] as TraceEvent[],
    initial_state: args.result.initial_state,
    final_state: args.result.final_state,
    status: args.result.status,
    summary: {
      event_count: args.result.summary.event_count,
      steps: args.result.summary.steps,
    },
  };
  if (args.parent !== undefined) {
    run.parent = args.parent;
  }
  if (args.result.failure !== null) {
    run.failure = args.result.failure;
  }
  return run;
}

function nearestCheckpoint(seq: number): number {
  const interval = CHECKPOINT_INTERVAL > 0 ? CHECKPOINT_INTERVAL : 1;
  if (!Number.isFinite(seq) || seq <= 0) {
    return 0;
  }
  return Math.floor(seq / interval) * interval;
}

function tickUntilEvents(interpreter: Interpreter, target: number): void {
  while (
    interpreter.getState().status === "running" &&
    interpreter.getState().events.length < target
  ) {
    interpreter.tick();
  }
}

/**
 * Run `program` on `input`, pausing at the nearest checkpoint at or before
 * `checkpointSeq` and resuming from there. Because the input already carries
 * the edit, the event stream is identical to a fresh run on that input. Used
 * when no prefix can be reused (checkpoint 0, or the run ends first).
 */
function executeResumed(
  program: string,
  setup: RunSetup,
  input: Input,
  decisions: readonly DecisionOverride[],
  checkpointSeq: number,
): InterpreterResult {
  const parsed = parseOrThrow(program);
  const options = buildLangOptions(setup, input, decisions);
  const interpreter = createInterpreter(parsed, options);
  tickUntilEvents(interpreter, nearestCheckpoint(checkpointSeq));
  const state = interpreter.getState();
  if (state.status !== "running") {
    return interpreter.run();
  }
  return resumeInterpreter(parsed, state, options).run();
}

/** Apply a data edit to a replayed checkpoint world, keeping both aliases. */
function editCheckpointWorld(
  world: State,
  index: number,
  value: number,
): { readonly world: State; readonly oldValue: number } {
  const next: State = { ...world };
  let oldValue: number | null = null;
  for (const key of ["array", "arr"]) {
    const array = world[key];
    if (!Array.isArray(array)) {
      continue;
    }
    if (index >= array.length) {
      throw new Error(
        `data fork: index ${String(index)} is outside the array of length ${String(
          array.length,
        )}`,
      );
    }
    const current = array[index];
    if (typeof current !== "number" || !Number.isFinite(current)) {
      throw new Error("data fork: checkpoint array value is not a number");
    }
    if (oldValue === null) {
      oldValue = current;
    }
    const copy = [...array];
    copy[index] = value;
    next[key] = copy;
  }
  if (oldValue === null) {
    throw new Error("data fork: checkpoint state has no array");
  }
  return { world: next, oldValue };
}

/** A replay-valid encoding of a checkpoint data edit (spec event catalogue). */
function writeEvent(
  seq: number,
  index: number,
  oldValue: number,
  newValue: number,
): TraceEvent {
  return {
    seq,
    event_id: `ev_${String(seq).padStart(4, "0")}`,
    type: "write",
    payload: { index, old_value: oldValue, new_value: newValue },
  };
}

/** Earliest run in the current program era (root or the last code fork). */
function lineageRoot(tree: RunTree, run: Run): Run {
  let current = run;
  for (;;) {
    if (current.parent === undefined) {
      return current;
    }
    const parent = tree.runs[current.parent.runId];
    if (parent === undefined || parent.program !== current.program) {
      return current;
    }
    current = parent;
  }
}

type DataOverride = Extract<Override, { kind: "data" }>;

function dataOverridesOf(run: Run): DataOverride[] {
  return run.overrides.filter(
    (override): override is DataOverride => override.kind === "data",
  );
}

/**
 * Reconstruct a run's interpreter state at `target` events. The lineage is
 * replayed from its era root input, and every ancestor data override is
 * applied to the world at its own checkpoint boundary. This keeps nested data
 * forks consistent with their parent, not just root forks.
 */
function replayLineageToCheckpoint(
  tree: RunTree,
  run: Run,
  setup: RunSetup,
  target: number,
): InterpreterState {
  const base = lineageRoot(tree, run);
  const parsed = parseOrThrow(run.program);
  const options = buildLangOptions(
    setup,
    base.input,
    decisionOverrides(run.overrides),
  );
  const interpreter = createInterpreter(parsed, options);
  const edits = dataOverridesOf(run)
    .map((override) => ({
      index: override.index,
      value: override.value,
      boundary: nearestCheckpoint(override.atSeq),
    }))
    .sort((left, right) => left.boundary - right.boundary);

  let next = 0;
  const applyReady = (count: number): void => {
    // The parent prefix is [0, target): an ancestor edit exactly at `target`
    // belongs to the child's window, so the reconstructed state is pre-edit.
    const limit = count === target ? target - 1 : count;
    while (next < edits.length) {
      const edit = edits[next];
      if (edit === undefined || edit.boundary > limit) {
        return;
      }
      const state = interpreter.getState();
      const edited = editCheckpointWorld(state.world, edit.index, edit.value);
      state.world = edited.world;
      // Checkpoint-0 edits are materialised from the start, matching the
      // fresh-run fallback. Later edits appear in the event stream exactly as
      // the parent's synthetic `write` events do, so event indices line up.
      if (edit.boundary > 0) {
        state.events.push(
          writeEvent(state.events.length, edit.index, edited.oldValue, edit.value),
        );
      }
      next += 1;
    }
  };
  // Checkpoint-0 edits take effect before the first event.
  applyReady(0);
  while (
    interpreter.getState().status === "running" &&
    interpreter.getState().events.length < target
  ) {
    interpreter.tick();
    applyReady(interpreter.getState().events.length);
  }
  return interpreter.getState();
}

/**
 * Data fork that reuses the parent prefix. Reconstruct the parent state at the
 * nearest checkpoint at or before `checkpointSeq`, apply the edit to that
 * checkpoint world (both `array` and `arr` aliases), then resume. Events before
 * the checkpoint are the parent's verbatim; the edit is encoded as a `write`
 * event at the checkpoint so the spliced trace remains replay-valid and
 * `firstDivergence` is the checkpoint, not seq 0.
 */
function executeCheckpointFork(
  tree: RunTree,
  parent: Run,
  setup: RunSetup,
  editedInput: Input,
  decisions: readonly DecisionOverride[],
  checkpointSeq: number,
  edit: { readonly index: number; readonly value: number },
): InterpreterResult {
  const target = nearestCheckpoint(checkpointSeq);
  const parentEvents = parent.events;
  if (target <= 0 || target >= parentEvents.length) {
    return executeResumed(
      parent.program,
      setup,
      editedInput,
      decisions,
      checkpointSeq,
    );
  }

  const state = replayLineageToCheckpoint(tree, parent, setup, target);
  if (state.status !== "running") {
    return executeResumed(
      parent.program,
      setup,
      editedInput,
      decisions,
      checkpointSeq,
    );
  }

  const boundary = Math.min(target, state.events.length, parentEvents.length);
  if (boundary <= 0) {
    return executeResumed(
      parent.program,
      setup,
      editedInput,
      decisions,
      checkpointSeq,
    );
  }
  const { world, oldValue } = editCheckpointWorld(
    state.world,
    edit.index,
    edit.value,
  );
  const parsed = parseOrThrow(parent.program);
  const options = buildLangOptions(setup, parent.input, decisions);
  const resumed: InterpreterState = {
    ...state,
    world,
    events: [
      ...parentEvents.slice(0, boundary),
      writeEvent(boundary, edit.index, oldValue, edit.value),
    ],
  };
  return resumeInterpreter(parsed, resumed, options).run();
}

/**
 * Run `program` and inject `override` just before the built-in call index it
 * names. The interpreter state at that boundary is resumed; calls before it are
 * unchanged.
 */
function executeAfterBuiltin(
  program: string,
  setup: RunSetup,
  input: Input,
  baseDecisions: readonly DecisionOverride[],
  atBuiltinCall: number,
  override: DecisionOverride,
): InterpreterResult {
  const parsed = parseOrThrow(program);
  const options = buildLangOptions(setup, input, baseDecisions);
  const interpreter = createInterpreter(parsed, options);
  while (
    interpreter.getState().status === "running" &&
    interpreter.getState().builtinCalls < atBuiltinCall
  ) {
    interpreter.tick();
  }
  const state = interpreter.getState();
  if (state.status !== "running") {
    return interpreter.run();
  }
  const kept = state.overrides.filter(
    (existing) => existing.atBuiltinCall !== atBuiltinCall,
  );
  const injected: InterpreterState = {
    ...state,
    overrides: [...kept, override],
  };
  return resumeInterpreter(parsed, injected, options).run();
}

/** Execute a program once and wrap the result as a root `Run`. */
export function executeRun(
  program: string,
  input: Input,
  options: ForkRunOptions = {},
): Run {
  const setup = setupFrom(program, options);
  const shaped = shapeInput(setup, input);
  const overrides = [...(options.overrides ?? [])];
  const result = executeSource(
    program,
    buildLangOptions(setup, shaped, decisionOverrides(overrides)),
  );
  return toRun({
    program,
    input: shaped,
    algo: setup.algo,
    overrides,
    result,
  });
}

// ---------------------------------------------------------------------- tree

function addRun(tree: RunTree, run: Run, setup: RunSetup): RunTree {
  const runs: Record<string, Run> = { ...tree.runs, [run.id]: run };
  const setups: Record<string, RunSetup> = { ...tree.setups, [run.id]: setup };
  const order = tree.order.includes(run.id)
    ? [...tree.order]
    : [...tree.order, run.id];
  return prune(
    {
      runs,
      rootId: tree.rootId,
      pinned: tree.pinned,
      order,
      setups,
    },
    run.id,
  );
}

/**
 * Enforce the live-branch cap. `keep` is the run just added: it is pruned only
 * when another unpinned branch can go instead, so a successful fork never
 * silently returns a tree without its new run. When every other live branch is
 * pinned the cap is exceeded rather than dropping the new branch (E12).
 */
function prune(tree: RunTree, keep?: string): RunTree {
  const runs: Record<string, Run> = { ...tree.runs };
  const setups: Record<string, RunSetup> = { ...tree.setups };
  let order = [...tree.order];
  const pinned = new Set(tree.pinned);
  const liveBranches = (): string[] =>
    order.filter((id) => id !== tree.rootId && runs[id] !== undefined);

  while (liveBranches().length > MAX_LIVE_BRANCHES) {
    const parents = new Set<string>();
    for (const run of Object.values(runs)) {
      if (run.parent !== undefined) {
        parents.add(run.parent.runId);
      }
    }
    const prunable = liveBranches().filter(
      (id) => !pinned.has(id) && id !== keep,
    );
    // Prefer leaves so pruning never orphans a surviving child.
    let victim = prunable.find((id) => !parents.has(id));
    if (victim === undefined) {
      victim = prunable[0];
    }
    if (victim === undefined) {
      // Everything else is pinned: keep the new run and exceed the cap.
      break;
    }
    delete runs[victim];
    delete setups[victim];
    order = order.filter((id) => id !== victim);
  }

  return {
    runs,
    rootId: tree.rootId,
    pinned: tree.pinned,
    order,
    setups,
  };
}

/** Create the root run (the trunk) and an otherwise empty tree. */
export function createRoot(
  program: string,
  input: Input,
  options: ForkRunOptions = {},
): RunTree {
  const setup = setupFrom(program, options);
  const run = executeRun(program, input, options);
  return {
    runs: { [run.id]: run },
    rootId: run.id,
    pinned: [],
    order: [run.id],
    setups: { [run.id]: setup },
  };
}

function replaceDecision(
  overrides: readonly Override[],
  next: Extract<Override, { kind: "decision" }>,
): Override[] {
  const kept = overrides.filter(
    (override) =>
      !(
        override.kind === "decision" &&
        override.atBuiltinCall === next.atBuiltinCall
      ),
  );
  return [...kept, next];
}

function forkData(
  tree: RunTree,
  parent: Run,
  setup: RunSetup,
  seq: number,
  edit: Extract<Edit, { kind: "data" }>,
): RunTree {
  // Arrays keep the checkpoint-prefix path; other packs use their adapter and
  // a fresh resumption on the edited input.
  const adapter =
    setup.pack?.id === "arrays" ? undefined : setup.dataEdit;
  const input =
    adapter === undefined
      ? applyDataEdit(parent.input, edit.index, edit.value)
      : adapter.apply(parent.input, edit.index, edit.value);
  const override: Override = {
    kind: "data",
    atSeq: seq,
    index: edit.index,
    value: edit.value,
  };
  const overrides = [...parent.overrides, override];
  const result =
    adapter === undefined
      ? executeCheckpointFork(
          tree,
          parent,
          setup,
          input,
          decisionOverrides(overrides),
          seq,
          edit,
        )
      : executeResumed(
          parent.program,
          setup,
          input,
          decisionOverrides(overrides),
          0,
        );
  const run = toRun({
    program: parent.program,
    input,
    algo: setup.algo,
    overrides,
    result,
    parent: { runId: parent.id, seq },
  });
  return addRun(tree, run, setup);
}

function forkDecision(
  tree: RunTree,
  parent: Run,
  setup: RunSetup,
  seq: number,
  edit: Extract<Edit, { kind: "decision" }>,
): RunTree {
  const decision: Extract<Override, { kind: "decision" }> = {
    kind: "decision",
    atBuiltinCall: edit.atBuiltinCall,
    returnValue: edit.returnValue,
  };
  const overrides = replaceDecision(parent.overrides, decision);
  const baseDecisions = decisionOverrides(overrides).filter(
    (override) => override.atBuiltinCall !== edit.atBuiltinCall,
  );
  const result = executeAfterBuiltin(
    parent.program,
    setup,
    parent.input,
    baseDecisions,
    edit.atBuiltinCall,
    decision,
  );
  const run = toRun({
    program: parent.program,
    input: parent.input,
    algo: setup.algo,
    overrides,
    result,
    parent: { runId: parent.id, seq },
  });
  return addRun(tree, run, setup);
}

function forkCode(
  tree: RunTree,
  parent: Run,
  setup: RunSetup,
  edit: Extract<Edit, { kind: "code" }>,
): RunTree {
  const input = applyDataOverrides(parent.input, parent.overrides);
  const entry = setup.pack?.programs.find(
    (program) => program.source === edit.program,
  );
  const nextSetup: RunSetup = {
    ...setup,
    algo: entry?.id ?? parent.algo,
    rangeParams: entry?.rangeParams ?? setup.rangeParams,
  };
  const result = executeSource(
    edit.program,
    buildLangOptions(nextSetup, input, []),
  );
  const run = toRun({
    program: edit.program,
    input,
    algo: nextSetup.algo,
    overrides: [],
    result,
    parent: { runId: parent.id, seq: 0 },
  });
  return addRun(tree, run, nextSetup);
}

/**
 * Fork `runId` at `seq` with one edit. Returns a new tree; the parent run is
 * untouched. `seq` must be a non-negative integer; a code edit restarts at 0
 * and records `parent.seq = 0` regardless.
 */
export function fork(
  tree: RunTree,
  runId: string,
  seq: number,
  edit: Edit,
): RunTree {
  const parent = tree.runs[runId];
  if (parent === undefined) {
    throw new Error(`fork: unknown run '${runId}'`);
  }
  const setup = tree.setups[runId];
  if (setup === undefined) {
    throw new Error(`fork: missing setup for run '${runId}'`);
  }
  if (!Number.isInteger(seq) || seq < 0) {
    throw new Error("fork: seq must be a non-negative integer");
  }
  switch (edit.kind) {
    case "data":
      return forkData(tree, parent, setup, seq, edit);
    case "decision":
      return forkDecision(tree, parent, setup, seq, edit);
    case "code":
      return forkCode(tree, parent, setup, edit);
  }
}

/** Code fork helper: new program text, restart from step 0. */
export function rerun(
  tree: RunTree,
  runId: string,
  newProgram: string,
): RunTree {
  return fork(tree, runId, 0, { kind: "code", program: newProgram });
}

/** Pin or unpin a run so pruning leaves it alone. Returns a new tree. */
export function pinRun(
  tree: RunTree,
  runId: string,
  pinned = true,
): RunTree {
  if (tree.runs[runId] === undefined) {
    throw new Error(`pinRun: unknown run '${runId}'`);
  }
  const current = new Set(tree.pinned);
  if (pinned) {
    current.add(runId);
  } else {
    current.delete(runId);
  }
  return { ...tree, pinned: [...current] };
}
