/**
 * Arrays Topic Pack: integer array, sorting and binary search.
 *
 * Oracle class: sorting (sorted + permutation) and searching (truthful result
 * and a monotone window). Builtins are read-only; reducers are the only writers.
 */

import type { Pack } from "../types";
import { arrayDataEdit } from "../data-edit";
import { arraysInputSchema, generateArraysInput } from "./input";
import { arraysOracle } from "./oracle";
import { arraysPrograms } from "./programs";
import {
  arraysBuiltins,
  arraysReducers,
  initArraysState,
} from "./runtime";

export const arraysPack: Pack = {
  id: "arrays",
  title: "Arrays",
  template: "ArrayRow",
  inputSchema: arraysInputSchema,
  generateInput: generateArraysInput,
  initState: initArraysState,
  builtins: arraysBuiltins,
  reducers: arraysReducers,
  oracle: arraysOracle,
  programs: arraysPrograms,
  dataEdit: arrayDataEdit(),
};

export { arraysBuiltins, arraysReducers, initArraysState };
export { arraysOracle };
export { arraysPrograms };
