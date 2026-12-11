/**
 * Topic Pack contract (docs/vta-spec.md section 10).
 * Packs supply data plus one independent oracle; they never import src/lang.
 */

import type {
  EventType,
  Input,
  OracleResult,
  Run,
  State,
  TraceEvent,
} from "../vta/types";

/** Minimal schema surface; packs currently use zod or a hand-written parser. */
export type Schema<T = unknown> = {
  parse: (value: unknown) => T;
};

export type BuiltinResult = {
  payload: Record<string, unknown>;
  returnValue: unknown;
};

/** Read-only: compute() must not mutate state; the emitted event is replayed. */
export type BuiltinSpec = {
  name: string;
  arity: number;
  /** null = a pure query: it returns a value and emits no event. */
  eventType: EventType | null;
  compute: (state: State, args: readonly unknown[]) => BuiltinResult;
};

export type Reducer = (state: State, event: TraceEvent) => State;

export type ProgramEntry = {
  id: string;
  title: string;
  aliases: readonly string[];
  tags: readonly string[];
  /** TraceScript source text. */
  source: string;
  /** line number -> note with {placeholders}; notes contain no literal digits. */
  notes: Readonly<Record<number, string>>;
  /** [startName, endName] for programs that render range brackets. */
  rangeParams?: readonly [string, string];
};

export type PackTemplate =
  | "ArrayRow"
  | "LinkedList"
  | "StackQueue"
  | "Graph"
  | "Scheduler"
  | "Paging"
  | "BTree"
  | "Transactions";

/**
 * How a learner can change one value in this pack. The adapter is used by the
 * fork engine to create a data branch on a pack-specific input, without
 * pretending every pack has an array. `values` feeds the UI; `apply` must
 * return a new input that the pack schema still accepts.
 */
export type DataEditSpec = {
  readonly values: (input: Input) => readonly number[];
  readonly labels?: (input: Input) => readonly string[];
  readonly apply: (input: Input, index: number, value: number) => Input;
};

export type Pack = {
  id: string;
  title: string;
  template: PackTemplate;
  inputSchema: Schema<Input>;
  generateInput: (seed: number) => Input;
  initState: (input: Input) => State;
  builtins: readonly BuiltinSpec[];
  reducers: Partial<Record<EventType, Reducer>>;
  /** Must not import src/lang. Judged per oracle class, not per algorithm. */
  oracle: (input: Input, run: Run) => OracleResult;
  programs: readonly ProgramEntry[];
  /** Optional: lets "Change a value" work for non-array packs. */
  dataEdit?: DataEditSpec;
};

export type PackStatus = "ready" | "soon";

export type PackSummary = {
  id: string;
  title: string;
  status: PackStatus;
  tags: readonly string[];
};
