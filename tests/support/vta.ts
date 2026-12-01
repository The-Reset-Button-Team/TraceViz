/**
 * Test-facing contract for src/vta.
 *
 * Source of truth: docs/vta-spec.md sections 5, 6 and 8, plus the file layout
 * named in .claude/agents/vta-core.md. Accepted export aliases are listed in
 * docs/HANDOFF.md so vta-core can align; a missing export fails loudly.
 */
import type { Pack } from "../../src/packs/types";
import type {
  Run,
  State,
  TraceEvent,
  ValidationResult,
} from "../../src/vta/types";
import * as canonicalNamespace from "../../src/vta/canonical";
import * as diffNamespace from "../../src/vta/diff";
import * as oraclesNamespace from "../../src/vta/oracles";
import * as reducerNamespace from "../../src/vta/reducer";
import * as snapshotNamespace from "../../src/vta/snapshot";
import * as validatorNamespace from "../../src/vta/validator";
import { pickFunction } from "./resolve";

export type CanonicalJson = (value: unknown) => string;
export type Hash = (value: unknown) => string | Promise<string>;
export type ApplyEvent = (state: State, event: TraceEvent) => State;
export type IsSortedPermutation = (
  original: readonly number[],
  result: readonly number[],
) => unknown;
export type BinarySearchOracle = (
  sorted: readonly number[],
  target: number,
  index: number,
) => unknown;
export type BfsDistances = (
  graph: unknown,
  start: string,
) => unknown;
export type ValidateRun = (run: Run, pack?: Pack) => ValidationResult;
export type StateAt = (run: Run, seq: number) => State;
export type FirstDivergence = (
  a: Run,
  b: Run,
) => { seq: number; kind?: string } | null;

export const canonicalJson = pickFunction<CanonicalJson>(canonicalNamespace, [
  "canonicalJson",
  "canonicalStringify",
  "stableStringify",
]);

export const hashCanonical = pickFunction<Hash>(canonicalNamespace, [
  "hashCanonical",
  "hashTrace",
  "hash",
]);

export const applyEvent = pickFunction<ApplyEvent>(reducerNamespace, [
  "applyEvent",
  "reduce",
]);

export const isSortedPermutation =
  pickFunction<IsSortedPermutation>(oraclesNamespace, [
    "isSortedPermutation",
  ]);

export const binarySearchOracle =
  pickFunction<BinarySearchOracle>(oraclesNamespace, ["binarySearchOracle"]);

export const bfsDistances =
  pickFunction<BfsDistances>(oraclesNamespace, ["bfsDistances"]);

export const validateRun = pickFunction<ValidateRun>(validatorNamespace, [
  "validateRun",
  "validateTrace",
  "validate",
]);

export const stateAt = pickFunction<StateAt>(snapshotNamespace, ["stateAt"]);

export const firstDivergence = pickFunction<FirstDivergence>(diffNamespace, [
  "firstDivergence",
]);

/**
 * Replay contract: state changes only through reducers applied to emitted
 * events. Pack reducers own pack event types; core reducers own the rest.
 * `checkpoint` is a storage detail (docs/HANDOFF.md), so it carries no state
 * transition of its own.
 */
export function replayRun(pack: Pack, run: Run): State {
  let state: State = run.initial_state;
  for (const event of run.events) {
    if (event.type === "checkpoint") {
      continue;
    }
    const packReducer = pack.reducers[event.type];
    state = packReducer ? packReducer(state, event) : applyEvent(state, event);
  }
  return state;
}

export async function hashOf(value: unknown): Promise<string> {
  return await Promise.resolve(hashCanonical(value));
}
