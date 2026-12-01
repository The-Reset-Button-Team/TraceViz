/**
 * Test-facing contract for src/lang (docs/vta-spec.md section 4).
 *
 * The spec fixes the language and the limits but does not name the entry points.
 * The accepted aliases below are the documented contract for this lane; see
 * docs/HANDOFF.md.
 */
import * as langNamespace from "../../src/lang/index";
import type { Input, Override, Run } from "../../src/vta/types";
import { pickFunction } from "./resolve";

export type RunOptions = {
  /** Program id recorded as `Run.algo`; pack oracles judge by oracle class. */
  algo?: string;
  overrides?: readonly Override[];
  packId?: string;
};

export type ParseProgram = (source: string) => unknown;

export type RunProgram = (
  source: string,
  input: Input,
  options?: RunOptions,
) => Run;

export const parseProgram = pickFunction<ParseProgram>(langNamespace, [
  "parseProgram",
  "parse",
]);

export const runProgram = pickFunction<RunProgram>(langNamespace, [
  "runProgram",
  "interpret",
  "run",
]);
