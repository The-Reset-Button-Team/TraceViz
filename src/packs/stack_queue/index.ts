/**
 * Stack/queue Topic Pack: LIFO and FIFO reference programs.
 *
 * Oracle class: list-backed ADT model. The oracle compares the operation order
 * against a plain array model.
 */

import type { Pack } from "../types";
import { stackQueueDataEdit } from "../data-edit";
import {
  generateStackQueueInput,
  stackQueueInputSchema,
} from "./input";
import { stackQueueOracle } from "./oracle";
import { stackQueuePrograms } from "./programs";
import {
  initStackQueueState,
  stackQueueBuiltins,
  stackQueueReducers,
} from "./runtime";

export const stackQueuePack: Pack = {
  id: "stack_queue",
  title: "Stacks and Queues",
  template: "StackQueue",
  inputSchema: stackQueueInputSchema,
  generateInput: generateStackQueueInput,
  initState: initStackQueueState,
  builtins: stackQueueBuiltins,
  reducers: stackQueueReducers,
  oracle: stackQueueOracle,
  programs: stackQueuePrograms,
  dataEdit: stackQueueDataEdit(),
};

export { initStackQueueState, stackQueueBuiltins, stackQueueReducers };
export { stackQueueOracle };
export { stackQueuePrograms };
