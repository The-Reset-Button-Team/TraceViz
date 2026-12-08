/**
 * B+ tree reference programs. The program chooses the path; the pack reducer
 * owns the split and promote so tree invariants cannot be broken by a learner
 * edit.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

const search: ProgramEntry = {
  id: "btree_search",
  title: "B+ Tree Search",
  aliases: ["btree search", "b+ tree search", "b-tree search", "index search"],
  tags: ["database", "dbms", "btree", "b+ tree", "index", "search"],
  source: source([
    "let node = root()",
    "let searching = 1",
    "let i = 0",
    "while searching == 1 do",
    "  visit_node(node)",
    "  if is_leaf(node) == 1 then",
    "    i = 0",
    "    while i < key_count(node) and searching == 1 do",
    "      if compare_key(node, i, target_value()) == 0 then",
    "        found_key(key_at(node, i))",
    "        searching = 0",
    "      end",
    "      i = i + 1",
    "    end",
    "    if searching == 1 then",
    "      not_found_key()",
    "      searching = 0",
    "    end",
    "  else",
    "    i = 0",
    "    while i < key_count(node) and searching == 1 do",
    "      if compare_key(node, i, target_value()) > 0 then",
    "        searching = 0",
    "      end",
    "      i = i + 1",
    "    end",
    "    node = child_for(node, target_value())",
    "    searching = 1",
    "  end",
    "end",
  ]),
  notes: {
    1: "Start at the root of the index.",
    5: "Read the keys in this node.",
    6: "A leaf holds the actual keys.",
    9: "Compare the key in this slot with the target.",
    10: "The target is in this leaf.",
    16: "The target is not in the index.",
    27: "Follow the child pointer that covers the target.",
  },
};

const insert: ProgramEntry = {
  id: "btree_insert",
  title: "B+ Tree Insert",
  aliases: ["btree insert", "b+ tree insert", "b-tree insert", "index insert"],
  tags: ["database", "dbms", "btree", "b+ tree", "index", "insert"],
  source: source([
    "let node = root()",
    "let descending = 1",
    "let i = 0",
    "while descending == 1 do",
    "  visit_node(node)",
    "  if is_leaf(node) == 1 then",
    "    descending = 0",
    "  else",
    "    i = 0",
    "    while i < key_count(node) do",
    "      compare_key(node, i, insert_value())",
    "      i = i + 1",
    "    end",
    "    node = child_for(node, insert_value())",
    "  end",
    "end",
    "insert_key(node, insert_value())",
  ]),
  notes: {
    1: "Start at the root of the index.",
    5: "Read the keys in this node.",
    6: "A leaf accepts the new key.",
    10: "Compare the new key with each separator.",
    14: "Follow the child pointer that covers the new key.",
    17: "Insert into the leaf; the pack rebalances the tree.",
  },
};

export const btreePrograms: readonly ProgramEntry[] = [search, insert];
