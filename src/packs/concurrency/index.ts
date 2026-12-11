/**
 * Concurrency Topic Pack: serial transactions, two-phase locking and a lost
 * update. The schedule is the trace; the oracle rebuilds the conflict graph.
 */

import type { Pack } from "../types";
import { concurrencyDataEdit } from "../data-edit";
import { concurrencyInputSchema, generateConcurrencyInput } from "./input";
import { concurrencyOracle } from "./oracle";
import { concurrencyPrograms } from "./programs";
import {
  concurrencyBuiltins,
  concurrencyReducers,
  initConcurrencyState,
} from "./runtime";

export const concurrencyPack: Pack = {
  id: "concurrency",
  title: "Concurrency",
  template: "Transactions",
  inputSchema: concurrencyInputSchema,
  generateInput: generateConcurrencyInput,
  initState: initConcurrencyState,
  builtins: concurrencyBuiltins,
  reducers: concurrencyReducers,
  oracle: concurrencyOracle,
  programs: concurrencyPrograms,
  dataEdit: concurrencyDataEdit(),
};

export { concurrencyBuiltins, concurrencyReducers, initConcurrencyState };
export { concurrencyOracle };
export { concurrencyPrograms };
