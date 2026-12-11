/**
 * Concurrency reference programs. Each program is the schedule itself; the
 * learner can reorder lines, remove locks, or fork a decision to see the
 * conflict graph and final values change.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const serial: ProgramEntry = {
  id: "txn_serial",
  title: "Serial Transactions",
  aliases: ["serial", "transaction serial", "serial schedule"],
  tags: ["dbms", "database", "transaction", "concurrency", "serializable"],
  source: source([
    "begin(1)",
    "focus(1)",
    "let a = read_var(0)",
    "write_var(0, a+1)",
    "commit(1)",
    "begin(2)",
    "focus(2)",
    "let b = read_var(0)",
    "write_var(0, b+1)",
    "commit(2)",
  ]),
  notes: {
    1: "Start the first transaction.",
    2: "Switch to the first transaction.",
    3: "The first transaction reads the shared value.",
    4: "It writes one more than the value it read.",
    5: "Commit the first transaction before the second begins.",
    7: "Switch to the second transaction.",
    8: "The second transaction reads the committed value.",
    9: "It writes one more again.",
    10: "Commit the second transaction.",
  },
};

const twoPhase: ProgramEntry = {
  id: "txn_2pl",
  title: "Two-Phase Locking",
  aliases: ["2pl", "two phase locking", "strict two phase locking", "transaction locks"],
  tags: ["dbms", "database", "transaction", "concurrency", "locking", "2pl"],
  source: source([
    "begin(1)",
    "begin(2)",
    "focus(1)",
    "lock(0)",
    "let a = read_var(0)",
    "write_var(0, a+1)",
    "unlock(0)",
    "commit(1)",
    "focus(2)",
    "lock(1)",
    "let b = read_var(1)",
    "lock(0)",
    "let c = read_var(0)",
    "write_var(0, c+1)",
    "unlock(0)",
    "unlock(1)",
    "commit(2)",
  ]),
  notes: {
    1: "Start the first transaction.",
    2: "Start the second transaction too, so their operations can interleave.",
    3: "Switch to the first transaction.",
    4: "The first transaction locks the shared value.",
    5: "The first transaction reads the value while holding the lock.",
    6: "It writes one more than the value it read.",
    7: "Release the lock after the write.",
    8: "Commit the first transaction.",
    9: "Switch to the second transaction.",
    10: "It locks its own variable first.",
    11: "It reads its own variable while holding the lock.",
    12: "It locks the shared value after the first transaction released it.",
    13: "It reads the committed value, so the update is not lost.",
    14: "It writes one more again.",
    15: "Release the shared value.",
    16: "Release its own variable.",
    17: "Commit the second transaction.",
  },
};

const lostUpdate: ProgramEntry = {
  id: "txn_lost_update",
  title: "Lost Update",
  aliases: ["lost update", "race", "transaction race", "no locks"],
  tags: ["dbms", "database", "transaction", "concurrency", "anomaly", "race"],
  source: source([
    "begin(1)",
    "begin(2)",
    "focus(1)",
    "let a = read_var(0)",
    "focus(2)",
    "let b = read_var(0)",
    "focus(1)",
    "write_var(0, a+1)",
    "commit(1)",
    "focus(2)",
    "write_var(0, b+1)",
    "commit(2)",
  ]),
  notes: {
    1: "Start the first transaction.",
    2: "Start the second transaction at the same time.",
    3: "Switch to the first transaction.",
    4: "The first transaction reads the shared value.",
    5: "Switch to the second transaction.",
    6: "The second transaction reads the same value before any write.",
    7: "Switch back to the first transaction.",
    8: "The first transaction writes one more.",
    9: "Commit the first transaction.",
    10: "Switch back to the second transaction.",
    11: "The second transaction writes one more from its stale read.",
    12: "Both commit, so one increment is lost.",
  },
};

export const concurrencyPrograms: readonly ProgramEntry[] = [
  serial,
  twoPhase,
  lostUpdate,
];
