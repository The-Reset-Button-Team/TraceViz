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

export const PACKS: readonly Pack[] = [
  arraysPack,
  linkedListPack,
  stackQueuePack,
  graphPack,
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
  {
    id: "os_scheduling",
    title: "OS Scheduling",
    status: "soon",
    tags: [
      "operating systems",
      "os",
      "scheduling",
      "cpu scheduling",
      "round robin",
      "first come first served",
      "shortest job first",
    ],
  },
  {
    id: "page_replacement",
    title: "Page Replacement",
    status: "soon",
    tags: [
      "operating systems",
      "os",
      "memory",
      "paging",
      "page replacement",
      "lru",
      "fifo",
      "optimal",
    ],
  },
  {
    id: "btree",
    title: "B-tree",
    status: "soon",
    tags: [
      "b-tree",
      "btree",
      "database",
      "databases",
      "index",
      "indexes",
      "search tree",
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
