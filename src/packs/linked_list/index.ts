/**
 * Linked-list Topic Pack: reverse, insert, delete, find-middle.
 *
 * Oracle class: list ADT model. The oracle replays the intended operation on a
 * plain array, checks traversal, cycles, and lost nodes.
 */

import type { Pack } from "../types";
import { linkedListDataEdit } from "../data-edit";
import { generateLinkedListInput, linkedListInputSchema } from "./input";
import { linkedListOracle } from "./oracle";
import { linkedListPrograms } from "./programs";
import {
  initLinkedListState,
  linkedListBuiltins,
  linkedListReducers,
} from "./runtime";

export const linkedListPack: Pack = {
  id: "linked_list",
  title: "Linked Lists",
  template: "LinkedList",
  inputSchema: linkedListInputSchema,
  generateInput: generateLinkedListInput,
  initState: initLinkedListState,
  builtins: linkedListBuiltins,
  reducers: linkedListReducers,
  oracle: linkedListOracle,
  programs: linkedListPrograms,
  dataEdit: linkedListDataEdit(),
};

export { initLinkedListState, linkedListBuiltins, linkedListReducers };
export { linkedListOracle };
export { linkedListPrograms };
