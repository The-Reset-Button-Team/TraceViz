/**
 * Transaction/concurrency runtime.
 *
 * A transaction is a logical actor; the schedule is the sequence of read,
 * write, lock and commit operations. Replay state is the schedule itself, so
 * the oracle can rebuild the conflict graph without trusting the program.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State } from "../../vta/types";
import { asInteger, argument } from "../util";
import { concurrencyInput } from "./input";

export type TxnStatus = "new" | "active" | "committed";

export type TxnRecord = {
  id: number;
  status: TxnStatus;
  reads: { variable: number; value: number }[];
  writes: { variable: number; value: number }[];
  locks: number[];
};

export type ScheduleOp = {
  txn: number;
  op: "begin" | "read" | "write" | "lock" | "unlock" | "commit";
  variable: number | null;
  value: number | null;
};

export type Conflict = {
  from: number;
  to: number;
  variable: number;
};

export type ConcurrencyState = {
  variables: number[];
  active: number | null;
  transactions: TxnRecord[];
  locks: (number | null)[];
  schedule: ScheduleOp[];
  conflicts: Conflict[];
  lastOp: ScheduleOp | null;
};

function asConcurrencyState(state: State): ConcurrencyState {
  return state as unknown as ConcurrencyState;
}

function txnOf(state: ConcurrencyState, id: number): TxnRecord {
  const txn = state.transactions.find((candidate) => candidate.id === id);
  if (txn === undefined) {
    throw new Error(`transaction ${String(id)} does not exist`);
  }
  return txn;
}

function ensureTxn(state: ConcurrencyState, id: number): TxnRecord {
  const existing = state.transactions.find((candidate) => candidate.id === id);
  if (existing !== undefined) {
    return existing;
  }
  const txn: TxnRecord = {
    id,
    status: "new",
    reads: [],
    writes: [],
    locks: [],
  };
  state.transactions.push(txn);
  return txn;
}

function variableOf(state: ConcurrencyState, index: number): number {
  if (index < 0 || index >= state.variables.length) {
    throw new Error(`variable ${String(index)} is out of range`);
  }
  return state.variables[index] as number;
}

function record(state: ConcurrencyState, op: ScheduleOp): void {
  state.schedule.push(op);
  state.lastOp = op;
}

function rebuildConflicts(state: ConcurrencyState): void {
  const conflicts: Conflict[] = [];
  const seen = new Set<string>();
  for (let later = 1; later < state.schedule.length; later += 1) {
    const right = state.schedule[later];
    if (right === undefined || right.variable === null) {
      continue;
    }
    if (right.op !== "read" && right.op !== "write") {
      continue;
    }
    for (let earlier = 0; earlier < later; earlier += 1) {
      const left = state.schedule[earlier];
      if (left === undefined || left.variable !== right.variable) {
        continue;
      }
      if (left.op !== "read" && left.op !== "write") {
        continue;
      }
      if (left.txn === right.txn) {
        continue;
      }
      if (left.op !== "write" && right.op !== "write") {
        continue;
      }
      const key = `${String(left.txn)}>${String(right.txn)}@${String(right.variable)}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      conflicts.push({
        from: left.txn,
        to: right.txn,
        variable: right.variable,
      });
    }
  }
  state.conflicts = conflicts;
}

function releaseLocks(state: ConcurrencyState, txnId: number): void {
  for (let index = 0; index < state.locks.length; index += 1) {
    if (state.locks[index] === txnId) {
      state.locks[index] = null;
    }
  }
  const txn = txnOf(state, txnId);
  txn.locks = [];
}

function checkpointId(value: string, prefix: string): number | null {
  if (!value.startsWith(prefix)) {
    return null;
  }
  const id = Number(value.slice(prefix.length));
  return Number.isInteger(id) && id >= 1 ? id : null;
}

export function initConcurrencyState(input: Input): State {
  const parsed = concurrencyInput(input);
  return {
    variables: [parsed.x, parsed.y],
    active: null,
    transactions: [],
    locks: [null, null],
    schedule: [],
    conflicts: [],
    lastOp: null,
  };
}

function txnArgument(args: readonly unknown[], index: number, label: string): number {
  return asInteger(argument(args, index, label), `${label} argument ${String(index)}`);
}

export const concurrencyBuiltins: readonly BuiltinSpec[] = [
  {
    name: "begin",
    arity: 1,
    eventType: "checkpoint",
    compute(_state, args) {
      const id = txnArgument(args, 0, "begin");
      return { payload: { snapshot_id: `begin:${String(id)}` }, returnValue: null };
    },
  },
  {
    name: "focus",
    arity: 1,
    eventType: "checkpoint",
    compute(_state, args) {
      const id = txnArgument(args, 0, "focus");
      return { payload: { snapshot_id: `focus:${String(id)}` }, returnValue: null };
    },
  },
  {
    name: "lock",
    arity: 1,
    eventType: "enqueue",
    compute(state, args) {
      const variable = txnArgument(args, 0, "lock");
      const current = asConcurrencyState(state);
      const owner = current.locks[variable] ?? null;
      return {
        payload: { value: variable },
        returnValue:
          owner === null || (current.active !== null && owner === current.active)
            ? 1
            : 0,
      };
    },
  },
  {
    name: "unlock",
    arity: 1,
    eventType: "dequeue",
    compute(_state, args) {
      const variable = txnArgument(args, 0, "unlock");
      return { payload: { value: variable }, returnValue: null };
    },
  },
  {
    name: "read_var",
    arity: 1,
    eventType: "read",
    compute(state, args) {
      const variable = txnArgument(args, 0, "read_var");
      const current = asConcurrencyState(state);
      const value = variableOf(current, variable);
      return { payload: { index: variable, value }, returnValue: value };
    },
  },
  {
    name: "write_var",
    arity: 2,
    eventType: "write",
    compute(state, args) {
      const variable = txnArgument(args, 0, "write_var");
      const value = txnArgument(args, 1, "write_var");
      const current = asConcurrencyState(state);
      return {
        payload: {
          index: variable,
          old_value: variableOf(current, variable),
          new_value: value,
        },
        returnValue: null,
      };
    },
  },
  {
    name: "commit",
    arity: 1,
    eventType: "visit",
    compute(_state, args) {
      const id = txnArgument(args, 0, "commit");
      return { payload: { node: id }, returnValue: null };
    },
  },
  {
    name: "var_value",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const variable = txnArgument(args, 0, "var_value");
      return {
        payload: {},
        returnValue: variableOf(asConcurrencyState(state), variable),
      };
    },
  },
];

export const concurrencyReducers: Partial<Record<EventType, Reducer>> = {
  checkpoint(state, event) {
    const current = asConcurrencyState(state);
    const snapshot = String(event.payload.snapshot_id ?? "");
    const beginId = checkpointId(snapshot, "begin:");
    if (beginId !== null) {
      const txn = ensureTxn(current, beginId);
      txn.status = "active";
      current.active = beginId;
      record(current, {
        txn: beginId,
        op: "begin",
        variable: null,
        value: null,
      });
      return { ...current };
    }
    const focusId = checkpointId(snapshot, "focus:");
    if (focusId !== null) {
      const txn = txnOf(current, focusId);
      if (txn.status === "committed") {
        throw new Error(`transaction ${String(focusId)} is already committed`);
      }
      current.active = focusId;
      return { ...current };
    }
    return { ...current };
  },
  read(state, event) {
    const current = asConcurrencyState(state);
    if (current.active === null) {
      throw new Error("read_var needs an active transaction");
    }
    const variable = asInteger(event.payload.index, "read.index");
    const value = asInteger(event.payload.value, "read.value");
    const actual = variableOf(current, variable);
    if (actual !== value) {
      throw new Error("read_var value does not match the shared variable");
    }
    const txn = txnOf(current, current.active);
    txn.reads.push({ variable, value });
    record(current, { txn: current.active, op: "read", variable, value });
    rebuildConflicts(current);
    return { ...current };
  },
  write(state, event) {
    const current = asConcurrencyState(state);
    if (current.active === null) {
      throw new Error("write_var needs an active transaction");
    }
    const variable = asInteger(event.payload.index, "write.index");
    const oldValue = asInteger(event.payload.old_value, "write.old_value");
    const value = asInteger(event.payload.new_value, "write.new_value");
    const actual = variableOf(current, variable);
    if (actual !== oldValue) {
      throw new Error("write_var old_value does not match the shared variable");
    }
    const txn = txnOf(current, current.active);
    current.variables[variable] = value;
    txn.writes.push({ variable, value });
    record(current, { txn: current.active, op: "write", variable, value });
    rebuildConflicts(current);
    return { ...current };
  },
  enqueue(state, event) {
    const current = asConcurrencyState(state);
    if (current.active === null) {
      throw new Error("lock needs an active transaction");
    }
    const variable = asInteger(event.payload.value, "lock.value");
    const txn = txnOf(current, current.active);
    if (current.locks[variable] === null) {
      current.locks[variable] = current.active;
      if (!txn.locks.includes(variable)) {
        txn.locks.push(variable);
      }
      record(current, {
        txn: current.active,
        op: "lock",
        variable,
        value: current.active,
      });
    }
    return { ...current };
  },
  dequeue(state, event) {
    const current = asConcurrencyState(state);
    if (current.active === null) {
      throw new Error("unlock needs an active transaction");
    }
    const variable = asInteger(event.payload.value, "unlock.value");
    if (current.locks[variable] === current.active) {
      current.locks[variable] = null;
      const txn = txnOf(current, current.active);
      txn.locks = txn.locks.filter((entry) => entry !== variable);
      record(current, {
        txn: current.active,
        op: "unlock",
        variable,
        value: current.active,
      });
    }
    return { ...current };
  },
  visit(state, event) {
    const current = asConcurrencyState(state);
    const id = asInteger(event.payload.node, "commit.node");
    const txn = txnOf(current, id);
    releaseLocks(current, id);
    txn.status = "committed";
    current.active = null;
    record(current, { txn: id, op: "commit", variable: null, value: null });
    return { ...current };
  },
};

export { rebuildConflicts };
