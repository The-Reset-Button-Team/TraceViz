/**
 * OS Scheduling Topic Pack: FCFS, SJF and Round Robin.
 *
 * Oracle class: policy simulation. The oracle re-simulates the policy from the
 * input and compares the Gantt chart, completion order and finish time.
 */

import type { Pack } from "../types";
import { schedulingDataEdit } from "../data-edit";
import { generateSchedInput, schedInputSchema } from "./input";
import { schedOracle } from "./oracle";
import { schedPrograms } from "./programs";
import { initSchedState, schedBuiltins, schedReducers } from "./runtime";

export const osSchedulingPack: Pack = {
  id: "os_scheduling",
  title: "OS Scheduling",
  template: "Scheduler",
  inputSchema: schedInputSchema,
  generateInput: generateSchedInput,
  initState: initSchedState,
  builtins: schedBuiltins,
  reducers: schedReducers,
  oracle: schedOracle,
  programs: schedPrograms,
  dataEdit: schedulingDataEdit(),
};

export { schedBuiltins, schedReducers, initSchedState };
export { schedOracle };
export { schedPrograms };
