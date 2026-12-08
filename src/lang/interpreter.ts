/**
 * Explicit-stack TraceScript interpreter.
 *
 * Execution is a task machine: every statement and expression lowers to small
 * JSON-serializable tasks, and call frames hold their own task and value
 * stacks. There is no host recursion in statement or expression evaluation, so
 * `InterpreterState` can be serialized at any tick boundary and resumed.
 *
 * Hard limits (steps, events, call depth, structure sizes) end a run with
 * status "limit", never a hang. Division by zero is an "error".
 */

import { blockOf, exprOf, stmtOf } from "./ast";
import type { BinaryOp, Expr, FunctionDef, Program, Stmt, UnaryOp } from "./ast";
import {
  applyCoreEvent,
  resolveBuiltins,
  resolveReducers,
  type RuntimeBuiltin,
} from "./builtins";
import { LangError } from "./errors";
import { parse, type ParseError } from "./parser";
import type { BuiltinSpec, Reducer } from "../packs/types";
import type {
  EventType,
  Failure,
  Input,
  Override,
  RunStatus,
  State,
  TraceEvent,
} from "../vta/types";
import {
  cloneJson,
  isInteger,
  isNodeRef,
  isValueArray,
  nodeRef,
  payloadValue,
  valueEquals,
  type Value,
} from "./values";

export type DecisionOverride = Extract<Override, { kind: "decision" }>;

export type Limits = {
  readonly maxSteps: number;
  readonly maxEvents: number;
  readonly maxCallDepth: number;
  readonly maxArrayLength: number;
  readonly maxGraphNodes: number;
  readonly maxGraphEdges: number;
  readonly maxLinkedListNodes: number;
};

export const DEFAULT_LIMITS: Limits = {
  maxSteps: 200_000,
  maxEvents: 5_000,
  maxCallDepth: 64,
  maxArrayLength: 32,
  maxGraphNodes: 24,
  maxGraphEdges: 80,
  maxLinkedListNodes: 32,
};

export type RunOptions = {
  readonly input?: Input;
  readonly initialData?: State;
  readonly overrides?: readonly DecisionOverride[];
  readonly rangeParams?: readonly [string, string] | null;
  readonly limits?: Partial<Limits>;
  readonly builtins?: readonly BuiltinSpec[];
  readonly reducers?: Partial<Record<EventType, Reducer>>;
};

// ------------------------------------------------------------------- machine

export type Task =
  | { k: "block"; block: number; index: number }
  | { k: "eval"; expr: number }
  | { k: "binop"; op: BinaryOp }
  | { k: "unop"; op: UnaryOp }
  | { k: "andTest"; rhs: number }
  | { k: "orTest"; rhs: number }
  | { k: "requireBool" }
  | { k: "indexRead"; name: string }
  | {
      k: "call";
      name: string;
      argc: number;
      line: number;
      column: number;
    }
  | { k: "drop" }
  | { k: "let"; name: string }
  | { k: "assign"; name: string }
  | { k: "indexAssign"; name: string; line: number }
  | { k: "return"; line: number }
  | { k: "forSetup"; stmt: number }
  | { k: "forLoop"; stmt: number; current: number; end: number; step: 1 | -1 }
  | { k: "forInSetup"; stmt: number }
  | { k: "forInLoop"; stmt: number; items: Value[]; index: number }
  | { k: "whileLoop"; stmt: number }
  | { k: "whileTest"; stmt: number }
  | { k: "ifBranch"; stmt: number };

export type CallFrame = {
  readonly fn: string;
  readonly depth: number;
  readonly args: Value[];
  readonly env: Record<string, Value>;
  readonly tasks: Task[];
  readonly values: Value[];
  /** Definition line, used for implicit return events. */
  readonly line: number;
};

export type InterpreterStatus = "running" | RunStatus;

export type InterpreterState = {
  readonly version: 1;
  status: InterpreterStatus;
  world: State;
  readonly initialState: State;
  readonly globals: Record<string, Value>;
  readonly frames: CallFrame[];
  readonly events: TraceEvent[];
  steps: number;
  builtinCalls: number;
  failure: Failure | null;
  readonly overrides: readonly DecisionOverride[];
  readonly limits: Limits;
  readonly rangeParams: readonly [string, string] | null;
};

export type InterpreterResult = {
  readonly status: RunStatus;
  readonly events: readonly TraceEvent[];
  readonly initial_state: State;
  readonly final_state: State;
  readonly summary: { readonly event_count: number; readonly steps: number };
  readonly failure: Failure | null;
  readonly state: InterpreterState;
};

export type Interpreter = {
  getState(): InterpreterState;
  tick(): void;
  run(): InterpreterResult;
};

export type ExecutionResult = InterpreterResult & {
  /** False when the source did not parse; the run then has status "error". */
  readonly ok: boolean;
  readonly parseError: ParseError | null;
};

const MAIN_FN = "<main>";

/**
 * Variable and function tables are null-prototype objects so identifiers such
 * as `__proto__` and `constructor` are plain own properties, never links to
 * `Object.prototype` (red-team E9-E11).
 */
function emptyEnv(): Record<string, Value> {
  return Object.create(null) as Record<string, Value>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function eventId(seq: number): string {
  return `ev_${String(seq).padStart(4, "0")}`;
}

function startId(value: unknown): string | null {
  if (isNodeRef(value)) {
    return value.__node;
  }
  if (typeof value === "string") {
    return value;
  }
  if (isInteger(value)) {
    return String(value);
  }
  return null;
}

function buildInitialWorld(options: RunOptions): State {
  if (options.initialData !== undefined) {
    return cloneJson(options.initialData);
  }
  const input: Input = options.input ?? {};
  const world: State = {};
  // Packs and vta-core use `array`; older inputs and tests use `arr`.
  const canonicalArray = input["array"];
  if (Array.isArray(canonicalArray)) {
    world["array"] = [...canonicalArray];
  }
  const arr = input["arr"];
  if (Array.isArray(arr)) {
    world["arr"] = [...arr];
  }
  const target = input["target"];
  if (isInteger(target)) {
    world["target"] = target;
  }
  const graph = input["graph"];
  if (isRecord(graph)) {
    world["graph"] = cloneJson(graph);
  } else if (Array.isArray(input["nodes"]) && Array.isArray(input["edges"])) {
    world["graph"] = {
      nodes: [...input["nodes"]],
      edges: cloneJson(input["edges"]),
    };
  }
  if (input["start"] !== undefined) {
    world["start"] = cloneJson(input["start"]);
  }
  return world;
}

function buildGlobals(world: State, options: RunOptions): Record<string, Value> {
  const globals: Record<string, Value> = emptyEnv();
  const input: Input = options.input ?? {};
  const worldArray = Array.isArray(world["array"])
    ? world["array"]
    : Array.isArray(world["arr"])
      ? world["arr"]
      : null;
  const inputArray = Array.isArray(input["array"])
    ? input["array"]
    : Array.isArray(input["arr"])
      ? input["arr"]
      : null;
  // Stack/queue programs read `arr`/`n` even though their pack state only has a
  // `container`; input.values is the source list they consume.
  const values = input["values"];
  const valuesArray = Array.isArray(values) ? values : null;
  const array = worldArray ?? inputArray ?? valuesArray;
  if (array !== null) {
    globals["n"] = array.length;
    if (worldArray === null) {
      const bound: Value[] = [];
      for (const item of array) {
        if (isInteger(item)) {
          bound.push(item);
        }
      }
      globals["arr"] = bound;
    }
  } else if (isInteger(input["n"])) {
    globals["n"] = input["n"];
  }
  const target = world["target"];
  if (isInteger(target)) {
    globals["target"] = target;
  }
  const graph = world["graph"];
  const graphStart = isRecord(graph) ? graph["start"] : undefined;
  const start = startId(world["start"] ?? graphStart ?? input["start"]);
  if (start !== null) {
    globals["start"] = nodeRef(start);
  }
  if (
    world["graph"] !== undefined ||
    Array.isArray(world["nodes"]) ||
    Array.isArray(world["edges"])
  ) {
    globals["graph"] = nodeRef("graph");
  }
  // Linked-list pack programs read these two input fields by name.
  if (isInteger(input["index"])) {
    globals["target_index"] = input["index"];
  }
  if (isInteger(input["value"])) {
    globals["target_value"] = input["value"];
  }
  return globals;
}

/** JSON serialization strips the null prototype; rebuild it on resume. */
function restoreNullProtoEnvs(state: InterpreterState): InterpreterState {
  const globals = emptyEnv();
  for (const key of Object.keys(state.globals)) {
    globals[key] = state.globals[key] as Value;
  }
  const frames = state.frames.map((frame) => {
    const env = emptyEnv();
    for (const key of Object.keys(frame.env)) {
      env[key] = frame.env[key] as Value;
    }
    return { ...frame, env };
  });
  return { ...state, globals, frames };
}

function mainFrame(): CallFrame {
  return {
    fn: MAIN_FN,
    depth: 0,
    args: [],
    env: emptyEnv(),
    tasks: [{ k: "block", block: 0, index: 0 }],
    values: [],
    line: 1,
  };
}

class InterpreterMachine implements Interpreter {
  private readonly program: Program;
  private readonly builtins: ReadonlyMap<string, RuntimeBuiltin>;
  private readonly reducers: Partial<Record<EventType, Reducer>>;
  private readonly state: InterpreterState;

  private constructor(
    program: Program,
    builtins: ReadonlyMap<string, RuntimeBuiltin>,
    reducers: Partial<Record<EventType, Reducer>>,
    state: InterpreterState,
  ) {
    this.program = program;
    this.builtins = builtins;
    this.reducers = reducers;
    this.state = state;
  }

  static create(program: Program, options?: RunOptions): Interpreter {
    const world = buildInitialWorld(options ?? {});
    const requested = options?.limits;
    const limits: Limits = {
      maxSteps: requested?.maxSteps ?? DEFAULT_LIMITS.maxSteps,
      maxEvents: requested?.maxEvents ?? DEFAULT_LIMITS.maxEvents,
      maxCallDepth: requested?.maxCallDepth ?? DEFAULT_LIMITS.maxCallDepth,
      maxArrayLength: requested?.maxArrayLength ?? DEFAULT_LIMITS.maxArrayLength,
      maxGraphNodes: requested?.maxGraphNodes ?? DEFAULT_LIMITS.maxGraphNodes,
      maxGraphEdges: requested?.maxGraphEdges ?? DEFAULT_LIMITS.maxGraphEdges,
      maxLinkedListNodes:
        requested?.maxLinkedListNodes ?? DEFAULT_LIMITS.maxLinkedListNodes,
    };
    const rangeParams: readonly [string, string] | null =
      options?.rangeParams === undefined || options?.rangeParams === null
        ? null
        : [options.rangeParams[0], options.rangeParams[1]];
    const machine = new InterpreterMachine(
      program,
      resolveBuiltins(options),
      resolveReducers(options),
      {
        version: 1,
        status: "running",
        world,
        initialState: cloneJson(world),
        globals: buildGlobals(world, options ?? {}),
        frames: [mainFrame()],
        events: [],
        steps: 0,
        builtinCalls: 0,
        failure: null,
        overrides: [...(options?.overrides ?? [])],
        limits,
        rangeParams,
      },
    );
    machine.enforceWorldLimits();
    return machine;
  }

  static resume(
    program: Program,
    state: InterpreterState,
    options?: RunOptions,
  ): Interpreter {
    if (state.version !== 1) {
      throw new Error("Unsupported TraceScript interpreter state version.");
    }
    return new InterpreterMachine(
      program,
      resolveBuiltins(options),
      resolveReducers(options),
      restoreNullProtoEnvs(cloneJson(state)),
    );
  }

  getState(): InterpreterState {
    return this.state;
  }

  tick(): void {
    const state = this.state;
    if (state.status !== "running") {
      return;
    }
    if (state.steps >= state.limits.maxSteps) {
      this.finishLimit(
        "step_limit",
        `Step limit of ${String(state.limits.maxSteps)} reached.`,
      );
      return;
    }
    state.steps += 1;

    const frame = state.frames[state.frames.length - 1];
    if (frame === undefined) {
      this.finishCompleted();
      return;
    }
    const task = frame.tasks.pop();
    if (task === undefined) {
      this.endFrame(null, frame.line);
      return;
    }
    try {
      this.execute(task, frame);
    } catch (caught) {
      this.fail(caught);
    }
  }

  run(): InterpreterResult {
    while (this.state.status === "running") {
      this.tick();
    }
    return this.result();
  }

  private result(): InterpreterResult {
    const state = this.state;
    const status: RunStatus =
      state.status === "running" ? "completed" : state.status;
    return {
      status,
      events: state.events,
      initial_state: state.initialState,
      final_state: state.world,
      summary: { event_count: state.events.length, steps: state.steps },
      failure: state.failure,
      state,
    };
  }

  // --------------------------------------------------------------- dispatch

  private execute(task: Task, frame: CallFrame): void {
    switch (task.k) {
      case "block":
        this.runBlock(task, frame);
        return;
      case "eval":
        this.scheduleExpr(exprOf(this.program, task.expr), frame);
        return;
      case "binop":
        this.runBinary(task.op, frame);
        return;
      case "unop":
        this.runUnary(task.op, frame);
        return;
      case "andTest":
        this.runLogicTest("and", task.rhs, frame);
        return;
      case "orTest":
        this.runLogicTest("or", task.rhs, frame);
        return;
      case "requireBool": {
        const value = this.popValue(frame, "a boolean");
        frame.values.push(this.booleanOf(value, "expected a boolean"));
        return;
      }
      case "indexRead":
        this.runIndexRead(task.name, frame);
        return;
      case "call":
        this.runCall(task, frame);
        return;
      case "drop":
        frame.values.pop();
        return;
      case "let":
        frame.env[task.name] = this.popValue(frame, "a value");
        return;
      case "assign":
        frame.env[task.name] = this.popValue(frame, "a value");
        return;
      case "indexAssign":
        this.runIndexAssign(task.name, task.line, frame);
        return;
      case "return": {
        const value = this.popValue(frame, "a return value");
        this.endFrame(value, task.line);
        return;
      }
      case "forSetup":
        this.runForSetup(task.stmt, frame);
        return;
      case "forLoop":
        this.runForLoop(task, frame);
        return;
      case "forInSetup":
        this.runForInSetup(task.stmt, frame);
        return;
      case "forInLoop":
        this.runForInLoop(task, frame);
        return;
      case "whileLoop": {
        const stmt = stmtOf(this.program, task.stmt);
        if (stmt.kind !== "while") {
          throw new Error("internal: whileLoop points at a non-while statement");
        }
        frame.tasks.push({ k: "whileTest", stmt: task.stmt });
        frame.tasks.push({ k: "eval", expr: stmt.condition.id });
        return;
      }
      case "whileTest": {
        const stmt = stmtOf(this.program, task.stmt);
        if (stmt.kind !== "while") {
          throw new Error("internal: whileTest points at a non-while statement");
        }
        const condition = this.booleanOf(
          this.popValue(frame, "a loop condition"),
          "while condition must be true or false",
        );
        if (condition) {
          frame.tasks.push({ k: "whileLoop", stmt: task.stmt });
          frame.tasks.push({ k: "block", block: stmt.body, index: 0 });
        }
        return;
      }
      case "ifBranch": {
        const stmt = stmtOf(this.program, task.stmt);
        if (stmt.kind !== "if") {
          throw new Error("internal: ifBranch points at a non-if statement");
        }
        const condition = this.booleanOf(
          this.popValue(frame, "a condition"),
          "if condition must be true or false",
        );
        const block = condition ? stmt.thenBody : stmt.elseBody;
        if (block !== null) {
          frame.tasks.push({ k: "block", block, index: 0 });
        }
        return;
      }
    }
  }

  private runBlock(task: { block: number; index: number }, frame: CallFrame): void {
    const block = blockOf(this.program, task.block);
    if (task.index >= block.length) {
      return;
    }
    const stmt = block[task.index];
    if (stmt === undefined) {
      return;
    }
    frame.tasks.push({ k: "block", block: task.block, index: task.index + 1 });
    this.scheduleStmt(stmt, frame);
  }

  private scheduleStmt(stmt: Stmt, frame: CallFrame): void {
    switch (stmt.kind) {
      case "def":
        return; // hoisted at parse time
      case "return":
        frame.tasks.push({ k: "return", line: stmt.line });
        if (stmt.value !== null) {
          frame.tasks.push({ k: "eval", expr: stmt.value.id });
        } else {
          frame.values.push(null);
        }
        return;
      case "let":
        frame.tasks.push({ k: "let", name: stmt.name });
        frame.tasks.push({ k: "eval", expr: stmt.value.id });
        return;
      case "assign":
        frame.tasks.push({ k: "assign", name: stmt.name });
        frame.tasks.push({ k: "eval", expr: stmt.value.id });
        return;
      case "indexAssign":
        frame.tasks.push({ k: "indexAssign", name: stmt.name, line: stmt.line });
        frame.tasks.push({ k: "eval", expr: stmt.value.id });
        frame.tasks.push({ k: "eval", expr: stmt.index.id });
        return;
      case "for":
        frame.tasks.push({ k: "forSetup", stmt: stmt.id });
        frame.tasks.push({ k: "eval", expr: stmt.to.id });
        frame.tasks.push({ k: "eval", expr: stmt.from.id });
        return;
      case "forIn":
        frame.tasks.push({ k: "forInSetup", stmt: stmt.id });
        frame.tasks.push({ k: "eval", expr: stmt.iterable.id });
        return;
      case "while":
        frame.tasks.push({ k: "whileLoop", stmt: stmt.id });
        return;
      case "if":
        frame.tasks.push({ k: "ifBranch", stmt: stmt.id });
        frame.tasks.push({ k: "eval", expr: stmt.condition.id });
        return;
      case "call":
        frame.tasks.push({ k: "drop" });
        frame.tasks.push({
          k: "call",
          name: stmt.name,
          argc: stmt.args.length,
          line: stmt.line,
          column: stmt.column,
        });
        this.pushArgumentEvals(stmt.args, frame);
        return;
    }
  }

  private scheduleExpr(expr: Expr, frame: CallFrame): void {
    switch (expr.kind) {
      case "int":
        frame.values.push(expr.value);
        return;
      case "bool":
        frame.values.push(expr.value);
        return;
      case "null":
        frame.values.push(null);
        return;
      case "var":
        frame.values.push(this.lookupVar(frame, expr.name));
        return;
      case "index":
        frame.tasks.push({ k: "indexRead", name: expr.name });
        frame.tasks.push({ k: "eval", expr: expr.index.id });
        return;
      case "call":
        frame.tasks.push({
          k: "call",
          name: expr.name,
          argc: expr.args.length,
          line: expr.line,
          column: expr.column,
        });
        this.pushArgumentEvals(expr.args, frame);
        return;
      case "unary":
        frame.tasks.push({ k: "unop", op: expr.op });
        frame.tasks.push({ k: "eval", expr: expr.operand.id });
        return;
      case "binary":
        if (expr.op === "and" || expr.op === "or") {
          frame.tasks.push({
            k: expr.op === "and" ? "andTest" : "orTest",
            rhs: expr.right.id,
          });
          frame.tasks.push({ k: "eval", expr: expr.left.id });
          return;
        }
        frame.tasks.push({ k: "binop", op: expr.op });
        frame.tasks.push({ k: "eval", expr: expr.right.id });
        frame.tasks.push({ k: "eval", expr: expr.left.id });
        return;
    }
  }

  private pushArgumentEvals(args: readonly Expr[], frame: CallFrame): void {
    for (let index = args.length - 1; index >= 0; index -= 1) {
      const arg = args[index];
      if (arg !== undefined) {
        frame.tasks.push({ k: "eval", expr: arg.id });
      }
    }
  }

  // ------------------------------------------------------------ expressions

  private runBinary(op: BinaryOp, frame: CallFrame): void {
    const right = this.popValue(frame, "right operand");
    const left = this.popValue(frame, "left operand");
    frame.values.push(this.binaryValue(op, left, right));
  }

  private runUnary(op: UnaryOp, frame: CallFrame): void {
    const operand = this.popValue(frame, "operand");
    if (op === "not") {
      frame.values.push(!this.booleanOf(operand, "'not' needs a boolean"));
      return;
    }
    const number = this.integerOf(operand, "unary '-' needs an integer");
    const result = -number;
    if (!Number.isSafeInteger(result)) {
      throw new LangError("integer_overflow", "Integer overflow in unary '-'.");
    }
    frame.values.push(result);
  }

  private runLogicTest(
    op: "and" | "or",
    rhs: number,
    frame: CallFrame,
  ): void {
    const left = this.booleanOf(
      this.popValue(frame, "left operand"),
      `'${op}' needs booleans`,
    );
    if (op === "and" && !left) {
      frame.values.push(false);
      return;
    }
    if (op === "or" && left) {
      frame.values.push(true);
      return;
    }
    frame.tasks.push({ k: "requireBool" });
    frame.tasks.push({ k: "eval", expr: rhs });
  }

  private binaryValue(op: BinaryOp, left: Value, right: Value): Value {
    if (op === "==") {
      return valueEquals(left, right);
    }
    if (op === "!=") {
      return !valueEquals(left, right);
    }
    if (op === "and" || op === "or") {
      const a = this.booleanOf(left, `'${op}' needs booleans`);
      const b = this.booleanOf(right, `'${op}' needs booleans`);
      return op === "and" ? a && b : a || b;
    }
    if (op === "<" || op === "<=" || op === ">" || op === ">=") {
      const a = this.integerOf(left, `'${op}' needs integers`);
      const b = this.integerOf(right, `'${op}' needs integers`);
      if (op === "<") {
        return a < b;
      }
      if (op === "<=") {
        return a <= b;
      }
      if (op === ">") {
        return a > b;
      }
      return a >= b;
    }
    const a = this.integerOf(left, `'${op}' needs integers`);
    const b = this.integerOf(right, `'${op}' needs integers`);
    if (op === "/" || op === "%") {
      if (b === 0) {
        throw new LangError("division_by_zero", "Division by zero.");
      }
      return op === "/" ? Math.floor(a / b) : a % b;
    }
    const result = op === "+" ? a + b : op === "-" ? a - b : a * b;
    if (!Number.isSafeInteger(result)) {
      throw new LangError("integer_overflow", `Integer overflow in '${op}'.`);
    }
    return result;
  }

  private runIndexRead(name: string, frame: CallFrame): void {
    const index = this.integerOf(
      this.popValue(frame, "an index"),
      "an index must be an integer",
    );
    const target = this.lookupVar(frame, name);
    if (!isValueArray(target)) {
      throw new LangError("type_error", `'${name}' is not an array.`);
    }
    if (index < 0 || index >= target.length) {
      frame.values.push(null);
      return;
    }
    const item = target[index];
    frame.values.push(item === undefined ? null : item);
  }

  private runIndexAssign(name: string, line: number, frame: CallFrame): void {
    const value = this.popValue(frame, "an assigned value");
    const index = this.integerOf(
      this.popValue(frame, "an index"),
      "an index must be an integer",
    );

    const worldArrayKey: "array" | "arr" | null = Array.isArray(
      this.state.world["array"],
    )
      ? "array"
      : Array.isArray(this.state.world["arr"])
        ? "arr"
        : null;
    const isWorldArray =
      !Object.hasOwn(frame.env, name) && name === "arr" && worldArrayKey !== null;
    if (isWorldArray) {
      const array =
        worldArrayKey === "array"
          ? this.state.world["array"]
          : this.state.world["arr"];
      if (!Array.isArray(array)) {
        throw new LangError("type_error", "'arr' is not an array.");
      }
      const oldValue = array[index];
      if (!isInteger(oldValue)) {
        throw new LangError(
          "invalid_index",
          `arr[${String(index)}] is outside the array.`,
        );
      }
      const newValue = this.integerOf(value, "arr[i] must be assigned an integer");
      const event = this.emitEvent(
        "write",
        { index, old_value: oldValue, new_value: newValue },
        line,
      );
      if (event !== null) {
        this.advanceWorld(event);
      }
      return;
    }

    const target = this.lookupVar(frame, name);
    if (!isValueArray(target)) {
      throw new LangError("type_error", `'${name}' is not an array.`);
    }
    if (index < 0 || index > target.length) {
      throw new LangError(
        "invalid_index",
        `Cannot assign ${name}[${String(index)}].`,
      );
    }
    const copy = [...target];
    copy[index] = value;
    frame.env[name] = copy;
  }

  // ------------------------------------------------------------------- calls

  private runCall(task: Extract<Task, { k: "call" }>, frame: CallFrame): void {
    if (task.argc > frame.values.length) {
      throw new Error("internal: call has too few argument values");
    }
    const args = frame.values.splice(
      frame.values.length - task.argc,
      task.argc,
    );

    const fn = this.program.functions[task.name];
    if (fn !== undefined) {
      this.callUserFunction(fn, args, task.line);
      return;
    }
    const builtin = this.builtins.get(task.name);
    if (builtin === undefined) {
      throw new LangError(
        "unknown_function",
        `'${task.name}' is not a defined function or builtin.`,
      );
    }
    if (builtin.arity !== args.length) {
      throw new LangError(
        "arity_mismatch",
        `${task.name} expects ${String(builtin.arity)} argument(s), got ${String(
          args.length,
        )}.`,
      );
    }

    const callIndex = this.state.builtinCalls;
    this.state.builtinCalls += 1;

    const result = builtin.compute(this.state.world, args);
    let returnValue: Value = result.returnValue;
    let payload: Record<string, unknown> = result.payload;
    const override = this.overrideAt(callIndex);
    if (override !== null) {
      returnValue = override.returnValue;
      if (Object.prototype.hasOwnProperty.call(payload, "result")) {
        payload = { ...payload, result: override.returnValue };
      }
      // Page replacement's victim event carries the chosen frame in `index`;
      // a decision fork must move that evidence with the overridden result.
      if (Object.prototype.hasOwnProperty.call(payload, "index")) {
        payload = { ...payload, index: override.returnValue };
      }
    }

    if (builtin.eventType !== null) {
      const event = this.emitEvent(builtin.eventType, payload, task.line);
      if (event === null) {
        return;
      }
      this.advanceWorld(event);
    }
    frame.values.push(returnValue);
  }

  private callUserFunction(
    fn: FunctionDef,
    args: Value[],
    line: number,
  ): void {
    if (fn.params.length !== args.length) {
      throw new LangError(
        "arity_mismatch",
        `${fn.name} expects ${String(fn.params.length)} argument(s), got ${String(
          args.length,
        )}.`,
      );
    }
    // The contract counts user frames only: the first user call is depth 0 and
    // `depth` equals `call_stack.length` before the push (red-team E13/E14).
    const depth = this.state.frames.length - 1;
    if (depth >= this.state.limits.maxCallDepth) {
      this.finishLimit(
        "call_depth",
        `Call depth limit of ${String(this.state.limits.maxCallDepth)} reached.`,
      );
      return;
    }
    const env: Record<string, Value> = emptyEnv();
    for (let index = 0; index < fn.params.length; index += 1) {
      const param = fn.params[index];
      const arg = args[index];
      if (param !== undefined && arg !== undefined) {
        env[param] = arg;
      }
    }

    const payload: Record<string, unknown> = {
      fn: fn.name,
      args: args.map((arg) => payloadValue(arg)),
      depth,
    };
    const range = this.rangeFor(fn, args);
    if (range !== null) {
      payload["range"] = range;
    }
    const event = this.emitEvent("call", payload, line);
    if (event === null) {
      return;
    }
    this.state.frames.push({
      fn: fn.name,
      depth,
      args,
      env,
      tasks: [{ k: "block", block: fn.body, index: 0 }],
      values: [],
      line: fn.line,
    });
  }

  private rangeFor(
    fn: FunctionDef,
    args: readonly Value[],
  ): { lo: number; hi: number } | null {
    const rangeParams = this.state.rangeParams;
    if (rangeParams === null) {
      return null;
    }
    const lowIndex = fn.params.indexOf(rangeParams[0]);
    const highIndex = fn.params.indexOf(rangeParams[1]);
    if (lowIndex < 0 || highIndex < 0) {
      return null;
    }
    const low = args[lowIndex];
    const high = args[highIndex];
    if (!isInteger(low) || !isInteger(high)) {
      return null;
    }
    return { lo: low, hi: high };
  }

  private endFrame(value: Value, line: number): void {
    const state = this.state;
    const frame = state.frames[state.frames.length - 1];
    if (frame === undefined) {
      this.finishCompleted();
      return;
    }
    state.frames.pop();
    if (frame.fn !== MAIN_FN) {
      const event = this.emitEvent(
        "return",
        { fn: frame.fn, value: payloadValue(value), depth: frame.depth },
        line,
      );
      if (event === null) {
        return;
      }
    }
    const parent = state.frames[state.frames.length - 1];
    if (parent === undefined) {
      this.finishCompleted();
      return;
    }
    parent.values.push(value);
  }

  // ------------------------------------------------------------------ loops

  private runForSetup(stmtId: number, frame: CallFrame): void {
    const stmt = stmtOf(this.program, stmtId);
    if (stmt.kind !== "for") {
      throw new Error("internal: forSetup points at a non-for statement");
    }
    const end = this.integerOf(
      this.popValue(frame, "the loop end"),
      "for bounds must be integers",
    );
    const start = this.integerOf(
      this.popValue(frame, "the loop start"),
      "for bounds must be integers",
    );
    frame.env[stmt.varName] = start;
    if (!inRange(start, end, stmt.step)) {
      return;
    }
    frame.tasks.push({
      k: "forLoop",
      stmt: stmtId,
      current: start,
      end,
      step: stmt.step,
    });
    frame.tasks.push({ k: "block", block: stmt.body, index: 0 });
  }

  private runForInSetup(stmtId: number, frame: CallFrame): void {
    const stmt = stmtOf(this.program, stmtId);
    if (stmt.kind !== "forIn") {
      throw new Error("internal: forInSetup points at a non-forIn statement");
    }
    const value = this.popValue(frame, "the loop collection");
    if (!isValueArray(value)) {
      throw new LangError(
        "type_error",
        "for ... in needs an array value.",
      );
    }
    if (value.length === 0) {
      return;
    }
    const items = [...value];
    const first = items[0];
    if (first === undefined) {
      return;
    }
    frame.env[stmt.varName] = first;
    frame.tasks.push({
      k: "forInLoop",
      stmt: stmtId,
      items,
      index: 0,
    });
    frame.tasks.push({ k: "block", block: stmt.body, index: 0 });
  }

  private runForInLoop(
    task: Extract<Task, { k: "forInLoop" }>,
    frame: CallFrame,
  ): void {
    const stmt = stmtOf(this.program, task.stmt);
    if (stmt.kind !== "forIn") {
      throw new Error("internal: forInLoop points at a non-forIn statement");
    }
    const next = task.index + 1;
    const item = task.items[next];
    if (item === undefined) {
      return;
    }
    frame.env[stmt.varName] = item;
    frame.tasks.push({
      k: "forInLoop",
      stmt: task.stmt,
      items: task.items,
      index: next,
    });
    frame.tasks.push({ k: "block", block: stmt.body, index: 0 });
  }

  private runForLoop(
    task: Extract<Task, { k: "forLoop" }>,
    frame: CallFrame,
  ): void {
    const stmt = stmtOf(this.program, task.stmt);
    if (stmt.kind !== "for") {
      throw new Error("internal: forLoop points at a non-for statement");
    }
    const next = task.current + task.step;
    if (!Number.isSafeInteger(next)) {
      throw new LangError("integer_overflow", "Integer overflow in loop counter.");
    }
    if (!inRange(next, task.end, task.step)) {
      return;
    }
    frame.env[stmt.varName] = next;
    frame.tasks.push({
      k: "forLoop",
      stmt: task.stmt,
      current: next,
      end: task.end,
      step: task.step,
    });
    frame.tasks.push({ k: "block", block: stmt.body, index: 0 });
  }

  // ----------------------------------------------------------------- values

  private popValue(frame: CallFrame, what: string): Value {
    const value = frame.values.pop();
    if (value === undefined) {
      throw new Error(`internal: missing ${what}`);
    }
    return value;
  }

  private integerOf(value: Value, message: string): number {
    if (!isInteger(value)) {
      throw new LangError("type_error", message);
    }
    return value;
  }

  private booleanOf(value: Value, message: string): boolean {
    if (typeof value !== "boolean") {
      throw new LangError("type_error", message);
    }
    return value;
  }

  private lookupVar(frame: CallFrame, name: string): Value {
    if (Object.hasOwn(frame.env, name)) {
      return frame.env[name] as Value;
    }
    if (Object.hasOwn(this.state.globals, name)) {
      return this.state.globals[name] as Value;
    }
    if (name === "arr") {
      return worldArrayValue(this.state.world);
    }
    throw new LangError(
      "undefined_variable",
      `Variable '${name}' is not defined.`,
    );
  }

  private overrideAt(index: number): DecisionOverride | null {
    for (const override of this.state.overrides) {
      if (override.atBuiltinCall === index) {
        return override;
      }
    }
    return null;
  }

  // ------------------------------------------------------------- event sink

  private emitEvent(
    type: EventType,
    payload: Record<string, unknown>,
    line: number,
  ): TraceEvent | null {
    const state = this.state;
    if (state.events.length >= state.limits.maxEvents) {
      this.finishLimit(
        "event_limit",
        `Event limit of ${String(state.limits.maxEvents)} reached.`,
      );
      return null;
    }
    const seq = state.events.length;
    const event: TraceEvent = {
      seq,
      event_id: eventId(seq),
      type,
      payload,
      source_ref: { line },
    };
    state.events.push(event);
    return event;
  }

  private advanceWorld(event: TraceEvent): void {
    const reducer = this.reducers[event.type];
    const next =
      reducer !== undefined
        ? reducer(this.state.world, event)
        : applyCoreEvent(this.state.world, event);
    if (next !== this.state.world) {
      this.state.world = next;
    }
    this.enforceWorldLimits();
  }

  private enforceWorldLimits(): void {
    const state = this.state;
    if (state.status !== "running") {
      return;
    }
    const limits = state.limits;
    const world = state.world;

    const arr = Array.isArray(world["array"])
      ? world["array"]
      : world["arr"];
    if (Array.isArray(arr) && arr.length > limits.maxArrayLength) {
      this.finishLimit(
        "array_too_long",
        `Array length ${String(arr.length)} exceeds the limit of ${String(
          limits.maxArrayLength,
        )}.`,
      );
      return;
    }

    const graph = world["graph"];
    if (isRecord(graph)) {
      const nodes = graph["nodes"];
      if (Array.isArray(nodes) && nodes.length > limits.maxGraphNodes) {
        this.finishLimit(
          "graph_too_large",
          `Graph has ${String(nodes.length)} nodes; limit is ${String(
            limits.maxGraphNodes,
          )}.`,
        );
        return;
      }
      const edges = graph["edges"];
      if (Array.isArray(edges) && edges.length > limits.maxGraphEdges) {
        this.finishLimit(
          "graph_too_large",
          `Graph has ${String(edges.length)} edges; limit is ${String(
            limits.maxGraphEdges,
          )}.`,
        );
        return;
      }
    }

    const nodes = world["nodes"];
    const nodeCount = Array.isArray(nodes)
      ? nodes.length
      : isRecord(nodes)
        ? Object.keys(nodes).length
        : 0;
    if (nodeCount > limits.maxLinkedListNodes) {
      this.finishLimit(
        "list_too_long",
        `Linked structure has ${String(nodeCount)} nodes; limit is ${String(
          limits.maxLinkedListNodes,
        )}.`,
      );
    }
  }

  // --------------------------------------------------------------- finish

  private finishCompleted(): void {
    if (this.state.status === "running") {
      this.state.status = "completed";
    }
  }

  private finishLimit(code: string, message: string): void {
    if (this.state.status !== "running") {
      return;
    }
    this.state.status = "limit";
    this.state.failure = { code, message };
  }

  private fail(caught: unknown): void {
    if (this.state.status !== "running") {
      return;
    }
    const code = caught instanceof LangError ? caught.code : "type_error";
    const message =
      caught instanceof Error ? caught.message : "Unknown interpreter error.";
    this.state.status = "error";
    this.state.failure = { code, message };
  }
}

function inRange(current: number, end: number, step: 1 | -1): boolean {
  return step === 1 ? current <= end : current >= end;
}

function worldArrayValue(world: State): Value[] {
  const arr = Array.isArray(world["array"])
    ? world["array"]
    : Array.isArray(world["arr"])
      ? world["arr"]
      : null;
  if (arr === null) {
    throw new LangError("type_error", "'arr' is not defined for this run.");
  }
  const out: Value[] = [];
  for (const item of arr) {
    if (!isInteger(item)) {
      throw new LangError("type_error", "'arr' must contain integers.");
    }
    out.push(item);
  }
  return out;
}

export function createInterpreter(
  program: Program,
  options?: RunOptions,
): Interpreter {
  return InterpreterMachine.create(program, options);
}

export function resumeInterpreter(
  program: Program,
  state: InterpreterState,
  options?: RunOptions,
): Interpreter {
  return InterpreterMachine.resume(program, state, options);
}

/** Parse and run source in one call. Parse errors are returned as data. */
export function executeSource(
  source: string,
  options?: RunOptions,
): ExecutionResult {
  const parsed = parse(source);
  if (!parsed.ok) {
    const world = buildInitialWorld(options ?? {});
    const failure: Failure = {
      code: "parse_error",
      message: `Line ${String(parsed.error.line)}, column ${String(
        parsed.error.column,
      )}: ${parsed.error.message}`,
    };
    const failedState: InterpreterState = {
      version: 1,
      status: "error",
      world,
      initialState: world,
      globals: emptyEnv(),
      frames: [],
      events: [],
      steps: 0,
      builtinCalls: 0,
      failure,
      overrides: [],
      limits: DEFAULT_LIMITS,
      rangeParams: null,
    };
    return {
      ok: false,
      status: "error",
      events: [],
      initial_state: world,
      final_state: world,
      summary: { event_count: 0, steps: 0 },
      failure,
      state: cloneJson(failedState),
      parseError: parsed.error,
    };
  }
  const result = createInterpreter(parsed.program, options).run();
  return { ok: true, ...result, parseError: null };
}
