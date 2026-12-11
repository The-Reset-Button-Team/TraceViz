/**
 * Pack registry.
 *
 * `src/lang` imports `allPackBuiltins()` so it never hard-codes packs. The
 * library imports `PACKS` and `SOON_PACKS` for offline topic matching.
 */

import type { BuiltinSpec, Pack, PackSummary } from "./types";
import { arraysPack } from "./arrays";
import { linkedListPack } from "./linked_list";
import { stackQueuePack } from "./stack_queue";
import { graphPack } from "./graph";
import { osSchedulingPack } from "./os_scheduling";
import { pageReplacementPack } from "./page_replacement";
import { btreePack } from "./btree";
import { concurrencyPack } from "./concurrency";

export const PACKS: readonly Pack[] = [
  arraysPack,
  linkedListPack,
  stackQueuePack,
  graphPack,
  osSchedulingPack,
  pageReplacementPack,
  btreePack,
  concurrencyPack,
];

export const PACKS_BY_ID: Readonly<Record<string, Pack>> = Object.freeze(
  Object.fromEntries(PACKS.map((pack) => [pack.id, pack])),
);

export function getPack(id: string): Pack | undefined {
  return PACKS_BY_ID[id];
}

export function allPackBuiltins(): readonly BuiltinSpec[] {
  return PACKS.flatMap((pack) => pack.builtins);
}

/**
 * Packs that are named in the contract but not built yet. They appear as
 * disabled "soon" chips; no programs or oracles are faked for them.
 */
export const SOON_PACKS: readonly PackSummary[] = [
  {
    id: "trees",
    title: "Trees (BST and heap)",
    status: "soon",
    tags: [
      "trees",
      "tree",
      "binary search tree",
      "bst",
      "heap",
      "priority queue",
      "inorder",
      "preorder",
      "postorder",
    ],
  },
];

const READY_PACK_TAGS: Readonly<Record<string, readonly string[]>> = {
  arrays: [
    "arrays",
    "array",
    "sorting",
    "sort",
    "search",
    "binary search",
    "compare",
    "swap",
  ],
  linked_list: [
    "linked list",
    "linked lists",
    "linkedlist",
    "list",
    "lists",
    "ll",
    "nodes",
    "pointers",
    "reverse",
    "insert",
    "delete",
    "middle",
  ],
  stack_queue: [
    "stack",
    "stacks",
    "queue",
    "queues",
    "lifo",
    "fifo",
    "push",
    "pop",
    "enqueue",
    "dequeue",
  ],
  graph: [
    "graph",
    "graphs",
    "bfs",
    "dfs",
    "traversal",
    "shortest path",
    "nodes",
    "edges",
  ],
  os_scheduling: [
    "operating systems",
    "os",
    "scheduling",
    "cpu scheduling",
    "gantt",
    "round robin",
    "fcfs",
    "first come first served",
    "sjf",
    "shortest job first",
    "quantum",
  ],
  page_replacement: [
    "operating systems",
    "os",
    "memory",
    "paging",
    "page replacement",
    "frames",
    "fifo",
    "lru",
    "optimal",
    "belady",
  ],
  btree: [
    "database",
    "databases",
    "dbms",
    "b-tree",
    "btree",
    "b+ tree",
    "index",
    "indexes",
    "search tree",
    "insert",
  ],
  concurrency: [
    "database",
    "databases",
    "dbms",
    "transaction",
    "transactions",
    "concurrency",
    "serializable",
    "serializability",
    "lost update",
    "two phase locking",
    "2pl",
    "locks",
    "isolation",
  ],
};

export function allPackSummaries(): readonly PackSummary[] {
  const ready = PACKS.map<PackSummary>((pack) => ({
    id: pack.id,
    title: pack.title,
    status: "ready",
    tags: READY_PACK_TAGS[pack.id] ?? [],
  }));
  return [...ready, ...SOON_PACKS];
}
