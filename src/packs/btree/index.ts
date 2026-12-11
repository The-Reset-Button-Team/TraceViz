/**
 * B+ Tree Topic Pack: index search and insert.
 *
 * Oracle class: ordered index. The oracle validates the tree invariants, the
 * leaf key set and the search/insert result.
 */

import type { Pack } from "../types";
import { btreeKeyDataEdit } from "../data-edit";
import { btreeInputSchema, generateBTreeInput } from "./input";
import { btreeOracle } from "./oracle";
import { btreePrograms } from "./programs";
import { btreeBuiltins, btreeReducers, initBTreeState } from "./runtime";

export const btreePack: Pack = {
  id: "btree",
  title: "B+ Tree",
  template: "BTree",
  inputSchema: btreeInputSchema,
  generateInput: generateBTreeInput,
  initState: initBTreeState,
  builtins: btreeBuiltins,
  reducers: btreeReducers,
  oracle: btreeOracle,
  programs: btreePrograms,
  dataEdit: btreeKeyDataEdit(),
};

export { btreeBuiltins, btreeReducers, initBTreeState };
export { btreeOracle };
export { btreePrograms };
