/**
 * Linked-list reference programs.
 *
 * The interpreter pre-builds the list from `values`; programs read
 * `target_index` and `target_value` when the operation needs them.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const reverse: ProgramEntry = {
  id: "linked_list_reverse",
  title: "Reverse a Linked List",
  aliases: [
    "reverse a linked list",
    "reverse linked list",
    "linked list reversal",
    "list reversal",
    "reverse list",
    "ll reverse",
    "linkedlist reverse",
    "reverse linkedlist",
    "reversal",
  ],
  tags: [
    "linked list",
    "linkedlist",
    "list",
    "ll",
    "reverse",
    "pointers",
    "nodes",
  ],
  source: source([
    "let prev = null",
    "let cur = head()",
    "while cur != null do",
    "  let nxt = next(cur)",
    "  setNext(cur, prev)",
    "  prev = cur",
    "  cur = nxt",
    "end",
    "setHead(prev)",
  ]),
  notes: {
    2: "Start at the current head {node}.",
    4: "Remember the next node {to} before rewiring.",
    5: "Point node {node} back to {to}.",
    9: "Make the last visited node the new head {node}.",
  },
};

const insert: ProgramEntry = {
  id: "linked_list_insert",
  title: "Insert into a Linked List",
  aliases: [
    "insert linked list",
    "linked list insert",
    "insert node",
    "ll insert",
    "insert into list",
    "add node",
  ],
  tags: [
    "linked list",
    "linkedlist",
    "list",
    "ll",
    "insert",
    "allocate",
    "pointers",
  ],
  source: source([
    "def insertAt(index, value)",
    "  let node = newNode(value)",
    "  if index == 0 then",
    "    setNext(node, head())",
    "    setHead(node)",
    "    return",
    "  end",
    "  let prev = head()",
    "  for k from 1 to index-1 do",
    "    prev = next(prev)",
    "  end",
    "  setNext(node, next(prev))",
    "  setNext(prev, node)",
    "end",
    "insertAt(target_index, target_value)",
  ]),
  notes: {
    1: "Insert a new value at a chosen position.",
    2: "Allocate a node holding {value}.",
    4: "Link the new node in front of the current head.",
    5: "Make the new node {node} the head.",
    10: "Follow the link to the next node {to}.",
    12: "Point the new node {node} at {to}.",
    13: "Point {node} at the new node {to}.",
    15: "Run the insertion on the chosen index and value.",
  },
};

const remove: ProgramEntry = {
  id: "linked_list_delete",
  title: "Delete from a Linked List",
  aliases: [
    "delete linked list",
    "linked list delete",
    "remove node",
    "ll delete",
    "delete from list",
    "remove from linked list",
  ],
  tags: [
    "linked list",
    "linkedlist",
    "list",
    "ll",
    "delete",
    "remove",
    "pointers",
  ],
  source: source([
    "def deleteAt(index)",
    "  let first = head()",
    "  if first == null then return end",
    "  if index == 0 then",
    "    setHead(next(first))",
    "    return",
    "  end",
    "  let prev = head()",
    "  for k from 1 to index-1 do",
    "    prev = next(prev)",
    "  end",
    "  let target = next(prev)",
    "  if target != null then",
    "    setNext(prev, next(target))",
    "  end",
    "end",
    "deleteAt(target_index)",
  ]),
  notes: {
    1: "Remove the node at a chosen position.",
    2: "Read the current head {node}.",
    5: "Skip the first node by moving the head to {node}.",
    10: "Follow the link to the next node {to}.",
    14: "Bypass the removed node by linking {node} to {to}.",
    17: "Run the deletion on the chosen index.",
  },
};

const findMiddle: ProgramEntry = {
  id: "linked_list_find_middle",
  title: "Find the Middle of a Linked List",
  aliases: [
    "find middle",
    "middle of linked list",
    "linked list middle",
    "ll middle",
    "slow fast pointers",
    "tortoise and hare",
    "find the middle node",
  ],
  tags: [
    "linked list",
    "linkedlist",
    "list",
    "ll",
    "middle",
    "traverse",
    "pointers",
  ],
  source: source([
    "def findMiddle()",
    "  let count = 0",
    "  let cur = head()",
    "  while cur != null do",
    "    count = count + 1",
    "    cur = next(cur)",
    "  end",
    "  if count == 0 then",
    "    return null",
    "  end",
    "  let steps = (count - 1 - ((count - 1) % 2)) / 2",
    "  let middle = head()",
    "  for k from 1 to steps do",
    "    middle = next(middle)",
    "  end",
    "  return value(middle)",
    "end",
    "findMiddle()",
  ]),
  notes: {
    3: "Start counting at the head {node}.",
    6: "Follow the pointer to {to} and count the node.",
    11: "Choose the lower middle position.",
    16: "Return the value {value} stored at the middle node.",
    18: "Run the search on the pre-built list.",
  },
};

export const linkedListPrograms: readonly ProgramEntry[] = [
  reverse,
  insert,
  remove,
  findMiddle,
];
