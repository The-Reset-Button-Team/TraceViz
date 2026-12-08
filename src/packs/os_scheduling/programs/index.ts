/**
 * CPU scheduling reference programs. The builtins expose the ready queue and
 * clock; each program below is the policy, not a hidden simulation.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const fcfs: ProgramEntry = {
  id: "os_fcfs",
  title: "First Come First Served",
  aliases: ["fcfs", "first come first served", "cpu scheduling", "os scheduling"],
  tags: ["os", "operating systems", "scheduling", "fcfs", "queue", "gantt"],
  source: source([
    "while done_count() < count() do",
    "  if current_pid() == null and ready_count() == 0 then",
    "    idle_to_next()",
    "  end",
    "  if current_pid() == null and ready_count() > 0 then",
    "    dispatch()",
    "  end",
    "  if current_pid() != null then",
    "    if remaining() == 1 then",
    "      tick()",
    "      finish()",
    "    else",
    "      tick()",
    "    end",
    "  end",
    "end",
  ]),
  notes: {
    1: "Keep scheduling until every process finishes.",
    2: "When the CPU is idle and no process is ready, jump to the next arrival.",
    6: "Dispatch the process at the front of the ready queue.",
    10: "Run the current process for one time unit.",
    11: "The burst is complete, so finish the process.",
    13: "Keep running because the burst is not complete.",
  },
};

const sjf: ProgramEntry = {
  id: "os_sjf",
  title: "Shortest Job First",
  aliases: ["sjf", "shortest job first", "shortest job", "cpu scheduling"],
  tags: ["os", "operating systems", "scheduling", "sjf", "gantt"],
  source: source([
    "while done_count() < count() do",
    "  if current_pid() == null and ready_count() == 0 then",
    "    idle_to_next()",
    "  end",
    "  if current_pid() == null and ready_count() > 0 then",
    "    pick_shortest()",
    "    dispatch()",
    "  end",
    "  if current_pid() != null then",
    "    if remaining() == 1 then",
    "      tick()",
    "      finish()",
    "    else",
    "      tick()",
    "    end",
    "  end",
    "end",
  ]),
  notes: {
    1: "Keep scheduling until every process finishes.",
    2: "When the CPU is idle and no process is ready, jump to the next arrival.",
    6: "Choose the ready process with the shortest remaining burst.",
    7: "Dispatch the chosen process.",
    11: "Run the current process for one time unit.",
    12: "The burst is complete, so finish the process.",
    14: "Keep running because the burst is not complete.",
  },
};

const rr: ProgramEntry = {
  id: "os_rr",
  title: "Round Robin",
  aliases: ["round robin", "rr", "time slice", "quantum", "cpu scheduling"],
  tags: ["os", "operating systems", "scheduling", "round robin", "quantum", "gantt"],
  source: source([
    "while done_count() < count() do",
    "  if current_pid() == null and ready_count() == 0 then",
    "    idle_to_next()",
    "  end",
    "  if current_pid() == null and ready_count() > 0 then",
    "    dispatch()",
    "  end",
    "  if current_pid() != null then",
    "    if remaining() == 1 then",
    "      tick()",
    "      finish()",
    "    else",
    "      if quantum_left() == 1 then",
    "        tick()",
    "        preempt()",
    "      else",
    "        tick()",
    "      end",
    "    end",
    "  end",
    "end",
  ]),
  notes: {
    1: "Keep scheduling until every process finishes.",
    2: "When the CPU is idle and no process is ready, jump to the next arrival.",
    6: "Dispatch the process at the front of the ready queue.",
    10: "Run the current process for one time unit.",
    11: "The burst is complete, so finish the process.",
    14: "Run the final time unit of this quantum.",
    15: "The quantum is used up; return the process to the ready queue.",
    17: "Keep running because the burst is not complete.",
  },
};

export const schedPrograms: readonly ProgramEntry[] = [fcfs, sjf, rr];
