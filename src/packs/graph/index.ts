/**
 * Graph Topic Pack: BFS and DFS.
 *
 * Oracle class: traversal/shortest path. The oracle checks queue/stack
 * discipline, reachability, and BFS distance layers against a plain model.
 */

import type { Pack } from "../types";
import { graphDataEdit } from "../data-edit";
import { generateGraphInput, graphInputSchema } from "./input";
import { graphOracle } from "./oracle";
import { graphPrograms } from "./programs";
import { graphBuiltins, graphReducers, initGraphState } from "./runtime";

export const graphPack: Pack = {
  id: "graph",
  title: "Graphs",
  template: "Graph",
  inputSchema: graphInputSchema,
  generateInput: generateGraphInput,
  initState: initGraphState,
  builtins: graphBuiltins,
  reducers: graphReducers,
  oracle: graphOracle,
  programs: graphPrograms,
  dataEdit: graphDataEdit(),
};

export { graphBuiltins, graphReducers, initGraphState };
export { graphOracle };
export { graphPrograms };
