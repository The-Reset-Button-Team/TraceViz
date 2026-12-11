/**
 * Page Replacement Topic Pack: FIFO, LRU and Optimal.
 *
 * Oracle class: memory policy simulation. The oracle re-runs the policy from
 * the reference string and compares frames, fault counts and evictions.
 */

import type { Pack } from "../types";
import { pageReferenceDataEdit } from "../data-edit";
import { generatePagingInput, pagingInputSchema } from "./input";
import { pagingOracle } from "./oracle";
import { pagingPrograms } from "./programs";
import { initPagingState, pagingBuiltins, pagingReducers } from "./runtime";

export const pageReplacementPack: Pack = {
  id: "page_replacement",
  title: "Page Replacement",
  template: "Paging",
  inputSchema: pagingInputSchema,
  generateInput: generatePagingInput,
  initState: initPagingState,
  builtins: pagingBuiltins,
  reducers: pagingReducers,
  oracle: pagingOracle,
  programs: pagingPrograms,
  dataEdit: pageReferenceDataEdit(),
};

export { pagingBuiltins, pagingReducers, initPagingState };
export { pagingOracle };
export { pagingPrograms };
