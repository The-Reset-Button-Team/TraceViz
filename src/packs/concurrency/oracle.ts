/**
 * Concurrency oracle. Independent of src/lang: it replays the schedule,
 * checks lock discipline (for 2PL), builds the conflict graph and judges the
 * final values. A lost update is a valid reference result for its own program,
 * but the oracle still reports that the schedule is not serializable.
 */

import type { OracleResult, Run } from "../../vta/types";
import {
  asInteger,
  asRecord,
  fail,
  messageOf,
  ok,
} from "../util";
import { concurrencyInput, type ConcurrencyInput } from "./input";

type Program = "serial" | "2pl" | "lost";

const PROGRAM_BY_ALGO: Readonly<Record<string, Program>> = {
  txn_serial: "serial",
  txn_2pl: "2pl",
  txn_lost_update: "lost",
};

type Op = {
  txn: number;
  op: "begin" | "read" | "write" | "lock" | "unlock" | "commit";
  variable: number | null;
  value: number | null;
};

type Conflict = { from: number; to: number; variable: number };

function parseSchedule(value: unknown): Op[] {
  if (!Array.isArray(value)) {
    throw new Error("final_state.schedule must be an array");
  }
  return value.map((entry, index) => {
    const record = asRecord(entry, `schedule[${index}]`);
    const op = record["op"];
    if (
      op !== "begin" &&
      op !== "read" &&
      op !== "write" &&
      op !== "lock" &&
      op !== "unlock" &&
      op !== "commit"
    ) {
      throw new Error(`schedule[${index}] has an unknown operation`);
    }
    const variable = record["variable"];
    const value = record["value"];
    return {
      txn: asInteger(record["txn"], `schedule[${index}].txn`),
      op,
      variable:
        variable === null || variable === undefined
          ? null
          : asInteger(variable, `schedule[${index}].variable`),
      value:
        value === null || value === undefined
          ? null
          : asInteger(value, `schedule[${index}].value`),
    };
  });
}

function parseVariables(value: unknown): number[] {
  if (!Array.isArray(value)) {
    throw new Error("final_state.variables must be an array");
  }
  return value.map((entry, index) => asInteger(entry, `variables[${index}]`));
}

function parseLocks(value: unknown): (number | null)[] {
  if (!Array.isArray(value)) {
    throw new Error("final_state.locks must be an array");
  }
  return value.map((entry, index) =>
    entry === null ? null : asInteger(entry, `locks[${index}]`),
  );
}

type TxnState = { id: number; status: string };

function parseTransactions(value: unknown): TxnState[] {
  if (!Array.isArray(value)) {
    throw new Error("final_state.transactions must be an array");
  }
  return value.map((entry, index) => {
    const record = asRecord(entry, `transactions[${index}]`);
    return {
      id: asInteger(record["id"], `transactions[${index}].id`),
      status: String(record["status"] ?? ""),
    };
  });
}

function conflictGraph(schedule: readonly Op[]): Conflict[] {
  const conflicts: Conflict[] = [];
  const seen = new Set<string>();
  for (let later = 1; later < schedule.length; later += 1) {
    const right = schedule[later];
    if (right === undefined || right.variable === null) {
      continue;
    }
    if (right.op !== "read" && right.op !== "write") {
      continue;
    }
    for (let earlier = 0; earlier < later; earlier += 1) {
      const left = schedule[earlier];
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
  return conflicts;
}

function hasCycle(nodes: readonly number[], conflicts: readonly Conflict[]): boolean {
  const edges = new Map<number, number[]>();
  for (const node of nodes) {
    edges.set(node, []);
  }
  for (const conflict of conflicts) {
    edges.get(conflict.from)?.push(conflict.to);
  }
  const color = new Map<number, 0 | 1 | 2>();
  for (const node of nodes) {
    color.set(node, 0);
  }
  const visit = (node: number): boolean => {
    color.set(node, 1);
    for (const next of edges.get(node) ?? []) {
      if (color.get(next) === 1) {
        return true;
      }
      if (color.get(next) === 0 && visit(next)) {
        return true;
      }
    }
    color.set(node, 2);
    return false;
  };
  for (const node of nodes) {
    if (color.get(node) === 0 && visit(node)) {
      return true;
    }
  }
  return false;
}

type Replay = {
  variables: number[];
  conflicts: Conflict[];
  cycle: boolean;
};

function replay(
  input: ConcurrencyInput,
  schedule: readonly Op[],
  requireLocks: boolean,
): Replay {
  const variables = [input.x, input.y];
  const locks: (number | null)[] = variables.map(() => null);
  const released = new Set<number>();
  const seenTxn = new Set<number>();

  for (const [index, op] of schedule.entries()) {
    if (op.txn < 1) {
      throw new Error(`schedule[${index}].txn must be positive`);
    }
    seenTxn.add(op.txn);
    if (op.op === "begin") {
      continue;
    }
    if (op.op === "commit") {
      for (let slot = 0; slot < locks.length; slot += 1) {
        if (locks[slot] === op.txn) {
          locks[slot] = null;
        }
      }
      continue;
    }
    if (op.variable === null || op.variable < 0 || op.variable >= variables.length) {
      throw new Error(`schedule[${index}] names an invalid variable`);
    }
    if (op.op === "lock") {
      if (released.has(op.txn)) {
        throw new Error("2PL: a transaction locked after releasing a lock");
      }
      if (locks[op.variable] === null) {
        locks[op.variable] = op.txn;
      } else if (locks[op.variable] !== op.txn) {
        throw new Error("lock was already held by another transaction");
      }
      continue;
    }
    if (op.op === "unlock") {
      if (locks[op.variable] !== op.txn) {
        throw new Error("unlock by a transaction that does not hold the lock");
      }
      locks[op.variable] = null;
      released.add(op.txn);
      continue;
    }
    if (requireLocks && locks[op.variable] !== op.txn) {
      throw new Error("2PL: read/write without holding the variable lock");
    }
    if (op.op === "read") {
      if (op.value !== variables[op.variable]) {
        throw new Error("read value does not match the shared variable");
      }
      continue;
    }
    if (op.value === null) {
      throw new Error("write needs a value");
    }
    variables[op.variable] = op.value;
  }

  if (seenTxn.size === 0) {
    throw new Error("the schedule contains no transactions");
  }
  const conflicts = conflictGraph(schedule);
  return {
    variables,
    conflicts,
    cycle: hasCycle([...seenTxn], conflicts),
  };
}

function expectValue(
  actual: unknown,
  expected: number,
  label: string,
): OracleResult | undefined {
  if (actual !== expected) {
    return {
      ok: false,
      code: `final_${label}`,
      message: `final ${label} does not match the serial reference`,
      expected,
      actual,
    };
  }
  return undefined;
}

function checkTransactionOrder(
  schedule: readonly Op[],
  program: Program,
): OracleResult | null {
  const reads = schedule.filter((op) => op.op === "read");
  const writes = schedule.filter((op) => op.op === "write");
  const expectedReads = program === "2pl" ? 3 : 2;
  if (reads.length !== expectedReads) {
    return fail(
      "read_count",
      `expected ${String(expectedReads)} reads, got ${String(reads.length)}`,
    );
  }
  if (writes.length !== 2) {
    return fail(
      "write_count",
      `expected two writes, got ${String(writes.length)}`,
    );
  }
  if (reads.map((op) => op.txn).join(",") !== (program === "2pl" ? "1,2,2" : "1,2")) {
    return fail(
      "read_order",
      "the reads are not in the transaction order this program intends",
    );
  }
  const readVariables =
    program === "2pl" ? "0,1,0" : "0,0";
  if (reads.map((op) => op.variable).join(",") !== readVariables) {
    return fail(
      "read_variables",
      "a transaction is reading a different shared variable than the program intends",
    );
  }
  if (writes.map((op) => op.txn).join(",") !== "1,2") {
    return fail(
      "write_order",
      "the writes are not in the transaction order this program intends",
    );
  }
  if (writes.map((op) => op.variable).join(",") !== "0,0") {
    return fail(
      "write_variables",
      "the writes must target the shared variable x",
    );
  }
  const locks = schedule.filter((op) => op.op === "lock");
  const unlocks = schedule.filter((op) => op.op === "unlock");
  if (program === "2pl") {
    if (
      locks.map((op) => `${String(op.txn)}:${String(op.variable)}`).join(",") !==
      "1:0,2:1,2:0"
    ) {
      return fail(
        "lock_shape",
        "the 2PL program must acquire x for T1, then y and x for T2",
      );
    }
    if (
      unlocks.map((op) => `${String(op.txn)}:${String(op.variable)}`).join(",") !==
      "1:0,2:0,2:1"
    ) {
      return fail(
        "unlock_shape",
        "the 2PL program must release x for T1, then x and y for T2",
      );
    }
  } else if (locks.length !== 0 || unlocks.length !== 0) {
    return fail(
      "unexpected_locks",
      "this program is not the lock-based reference",
    );
  }
  const begins = schedule
    .filter((op) => op.op === "begin")
    .map((op) => op.txn)
    .join(",");
  if (begins !== "1,2") {
    return fail(
      "begin_order",
      "the transactions must begin in the order this program intends",
    );
  }
  if (reads[0]?.txn !== 1) {
    return fail(
      "first_reader",
      "the first read must belong to transaction 1; check the focus/begin order",
    );
  }
  if (reads.length > 1 && reads[1]?.txn !== 2) {
    return fail(
      "second_reader",
      "the second read must belong to transaction 2; check the focus/begin order",
    );
  }
  if (writes[0]?.txn !== 1) {
    return fail(
      "first_writer",
      "the first write must belong to transaction 1; check the focus/begin order",
    );
  }
  if (writes.length > 1 && writes[1]?.txn !== 2) {
    return fail(
      "second_writer",
      "the second write must belong to transaction 2; check the focus/begin order",
    );
  }
  for (const txn of [1, 2]) {
    const begins = schedule.filter(
      (op) => op.txn === txn && op.op === "begin",
    ).length;
    const commits = schedule.filter(
      (op) => op.txn === txn && op.op === "commit",
    ).length;
    if (begins !== 1) {
      return fail(
        "begin_count",
        `transaction ${String(txn)} must begin exactly once`,
      );
    }
    if (commits !== 1) {
      return fail(
        "commit_count",
        `transaction ${String(txn)} must commit exactly once`,
      );
    }
  }
  return null;
}

export function concurrencyOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = concurrencyInput(asRecord(input, "concurrency input"));
    const program = PROGRAM_BY_ALGO[run.algo];
    if (program === undefined) {
      return fail(
        "unknown_program",
        `the concurrency oracle does not know program ${run.algo}`,
      );
    }
    const schedule = parseSchedule(run.final_state.schedule);
    const orderError = checkTransactionOrder(schedule, program);
    if (orderError !== null) {
      return orderError;
    }
    const stateVariables = parseVariables(run.final_state.variables);
    const stateLocks = parseLocks(run.final_state.locks);
    const transactions = parseTransactions(run.final_state.transactions);
    const replayed = replay(parsed, schedule, program === "2pl");

    const expectedX =
      program === "lost" ? parsed.x + 1 : parsed.x + 2;
    const expectedSerializable = program !== "lost";
    const mismatch =
      expectValue(stateVariables[0], expectedX, "x") ??
      expectValue(stateVariables[1], parsed.y, "y");
    if (mismatch !== undefined) {
      return mismatch;
    }
    if (stateVariables[0] !== replayed.variables[0]) {
      return {
        ok: false,
        code: "schedule_state",
        message: "final variables do not match the replayed schedule",
        expected: replayed.variables,
        actual: stateVariables,
      };
    }
    if (stateLocks.some((lock) => lock !== null)) {
      return fail("locks_not_released", "a lock was still held after the schedule ended");
    }
    if (replayed.cycle !== !expectedSerializable) {
      return {
        ok: false,
        code: "serializability",
        message: "the conflict graph does not match the program's expected outcome",
        expected: !expectedSerializable,
        actual: replayed.cycle,
      };
    }
    if (stateVariables[0] !== expectedX) {
      return fail("final_value", "unexpected final shared value");
    }
    if (transactions.length === 0) {
      return fail("no_transactions", "the run recorded no transactions");
    }
    if (transactions.some((txn) => txn.status !== "committed")) {
      return fail("uncommitted", "a transaction did not commit");
    }
    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}

export { conflictGraph, hasCycle, replay as replaySchedule };
