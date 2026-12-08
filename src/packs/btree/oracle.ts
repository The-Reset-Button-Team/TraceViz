/**
 * B+ tree oracle. Independent of src/lang: it rebuilds the expected key set,
 * validates the final tree invariants, and judges the search/insert result.
 */

import type { OracleResult, Run } from "../../vta/types";
import {
  asInteger,
  asRecord,
  fail,
  messageOf,
  ok,
} from "../util";
import { btreeInput, type BTreeInput } from "./input";

type Program = "search" | "insert";

const PROGRAM_BY_ALGO: Readonly<Record<string, Program>> = {
  btree_search: "search",
  btree_insert: "insert",
};

type Node = {
  id: number;
  keys: number[];
  children: number[];
  leaf: boolean;
};

const MAX_KEYS = 3;

function parseNodes(value: unknown): Node[] {
  if (!Array.isArray(value)) {
    throw new Error("final_state.nodes must be an array");
  }
  return value.map((entry, index) => {
    const record = asRecord(entry, `nodes[${index}]`);
    const keysRaw = record["keys"];
    const childrenRaw = record["children"];
    if (!Array.isArray(keysRaw) || !Array.isArray(childrenRaw)) {
      throw new Error(`nodes[${index}] needs keys and children arrays`);
    }
    return {
      id: asInteger(record["id"], `nodes[${index}].id`),
      keys: keysRaw.map((key, keyIndex) =>
        asInteger(key, `nodes[${index}].keys[${keyIndex}]`),
      ),
      children: childrenRaw.map((child, childIndex) =>
        asInteger(child, `nodes[${index}].children[${childIndex}]`),
      ),
      leaf: record["leaf"] === true,
    };
  });
}

function sortedUnique(values: readonly number[]): number[] {
  return [...new Set(values)].sort((left, right) => left - right);
}

function sameNumbers(left: readonly number[], right: readonly number[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function collectKeys(
  byId: ReadonlyMap<number, Node>,
  nodeId: number,
  seen: Set<number>,
): number[] {
  if (seen.has(nodeId)) {
    throw new Error("the tree contains a cycle");
  }
  seen.add(nodeId);
  const node = byId.get(nodeId);
  if (node === undefined) {
    throw new Error(`child ${String(nodeId)} does not exist`);
  }
  if (node.leaf) {
    return [...node.keys];
  }
  const keys: number[] = [];
  for (const child of node.children) {
    keys.push(...collectKeys(byId, child, seen));
  }
  return keys;
}

function subtreeMin(
  byId: ReadonlyMap<number, Node>,
  nodeId: number,
): number {
  const node = byId.get(nodeId);
  if (node === undefined) {
    throw new Error(`child ${String(nodeId)} does not exist`);
  }
  if (node.leaf) {
    if (node.keys.length === 0) {
      throw new Error("empty leaf");
    }
    return node.keys[0] as number;
  }
  const first = node.children[0];
  if (first === undefined) {
    throw new Error("internal node has no children");
  }
  return subtreeMin(byId, first);
}

function subtreeMax(
  byId: ReadonlyMap<number, Node>,
  nodeId: number,
): number {
  const node = byId.get(nodeId);
  if (node === undefined) {
    throw new Error(`child ${String(nodeId)} does not exist`);
  }
  if (node.leaf) {
    if (node.keys.length === 0) {
      throw new Error("empty leaf");
    }
    return node.keys[node.keys.length - 1] as number;
  }
  const last = node.children[node.children.length - 1];
  if (last === undefined) {
    throw new Error("internal node has no children");
  }
  return subtreeMax(byId, last);
}

function validateNode(node: Node, isRoot: boolean): void {
  if (node.keys.length > MAX_KEYS) {
    throw new Error(`node ${String(node.id)} has too many keys`);
  }
  for (let index = 1; index < node.keys.length; index += 1) {
    if ((node.keys[index] as number) <= (node.keys[index - 1] as number)) {
      throw new Error(`node ${String(node.id)} keys are not strictly sorted`);
    }
  }
  if (node.leaf) {
    if (node.children.length !== 0) {
      throw new Error(`leaf ${String(node.id)} has children`);
    }
    if (node.keys.length === 0) {
      throw new Error(`leaf ${String(node.id)} is empty`);
    }
    return;
  }
  if (node.keys.length === 0) {
    throw new Error(`internal node ${String(node.id)} has no keys`);
  }
  if (node.children.length !== node.keys.length + 1) {
    throw new Error(
      `internal node ${String(node.id)} must have one more child than key`,
    );
  }
  if (!isRoot && node.children.length < 2) {
    throw new Error(`internal node ${String(node.id)} is underfull`);
  }
}

function validateRanges(
  byId: ReadonlyMap<number, Node>,
  node: Node,
): void {
  if (node.leaf) {
    return;
  }
  for (let index = 0; index < node.children.length; index += 1) {
    const childId = node.children[index] as number;
    const min = subtreeMin(byId, childId);
    const max = subtreeMax(byId, childId);
    const lower = index === 0 ? null : (node.keys[index - 1] as number);
    const upper =
      index === node.keys.length ? null : (node.keys[index] as number);
    if (lower !== null && min < lower) {
      throw new Error(
        `child ${String(childId)} is below separator ${String(lower)}`,
      );
    }
    if (upper !== null && max >= upper) {
      throw new Error(
        `child ${String(childId)} reaches separator ${String(upper)}`,
      );
    }
    validateRanges(byId, byId.get(childId) as Node);
  }
}

function leafDepths(
  byId: ReadonlyMap<number, Node>,
  nodeId: number,
  depth: number,
  depths: Set<number>,
  seen: Set<number>,
): void {
  if (seen.has(nodeId)) {
    throw new Error("the tree contains a cycle");
  }
  seen.add(nodeId);
  const node = byId.get(nodeId);
  if (node === undefined) {
    throw new Error(`child ${String(nodeId)} does not exist`);
  }
  if (node.leaf) {
    depths.add(depth);
    return;
  }
  for (const child of node.children) {
    leafDepths(byId, child, depth + 1, depths, seen);
  }
}

function validateTree(
  nodes: readonly Node[],
  root: number,
): { byId: Map<number, Node>; depth: number } {
  const byId = new Map(nodes.map((node) => [node.id, node] as const));
  if (byId.size !== nodes.length) {
    throw new Error("node ids are not unique");
  }
  const rootNode = byId.get(root);
  if (rootNode === undefined) {
    throw new Error("the root id is missing from the node table");
  }
  const reachable = new Set<number>();
  collectKeys(byId, root, reachable);
  if (reachable.size !== nodes.length) {
    throw new Error("the tree has unreachable nodes");
  }
  for (const node of nodes) {
    validateNode(node, node.id === root);
  }
  validateRanges(byId, rootNode);
  const depths = new Set<number>();
  leafDepths(byId, root, 0, depths, new Set<number>());
  if (depths.size !== 1) {
    throw new Error("leaves are not at the same depth");
  }
  return { byId, depth: Math.max(...depths) };
}

function parseVisited(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((entry, index) =>
    asInteger(entry, `visited[${index}]`),
  );
}

function validateVisited(
  byId: ReadonlyMap<number, Node>,
  root: number,
  visited: readonly number[],
  depth: number,
  mustStartAtRoot: boolean,
): void {
  if (visited.length === 0) {
    throw new Error("the program never visited a node");
  }
  // A search walks the whole root-to-leaf path. An insert walks the same
  // path before the split; the split may add one level above it.
  const expectedLength = mustStartAtRoot ? depth + 1 : null;
  if (expectedLength !== null && visited.length !== expectedLength) {
    throw new Error("the visited path is shorter or longer than the tree depth");
  }
  if (
    !mustStartAtRoot &&
    visited.length !== depth &&
    visited.length !== depth + 1
  ) {
    throw new Error("the visited path does not match the tree depth");
  }
  if (mustStartAtRoot && visited[0] !== root) {
    throw new Error("the visited path does not start at the root");
  }
  for (let index = 1; index < visited.length; index += 1) {
    const parent = byId.get(visited[index - 1] as number);
    const child = visited[index] as number;
    if (parent === undefined || !parent.children.includes(child)) {
      throw new Error("the visited path is not a parent-child chain");
    }
  }
  const last = byId.get(visited[visited.length - 1] as number);
  if (last === undefined || !last.leaf) {
    throw new Error("the visited path does not end at a leaf");
  }
  if (!mustStartAtRoot) {
    // An insert can add a new root above the path it walked. The recorded
    // suffix must still be reachable from the final root.
    const parents = new Map<number, number>();
    for (const node of byId.values()) {
      for (const child of node.children) {
        parents.set(child, node.id);
      }
    }
    let cursor: number | undefined = visited[0];
    const seen = new Set<number>();
    while (cursor !== undefined && cursor !== root && !seen.has(cursor)) {
      seen.add(cursor);
      cursor = parents.get(cursor);
    }
    if (cursor !== root) {
      throw new Error("the visited path is not below the final root");
    }
  }
}

function resultMismatch(
  code: string,
  message: string,
  expected: unknown,
  actual: unknown,
): OracleResult {
  return { ok: false, code, message, expected, actual };
}

export function btreeOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed: BTreeInput = btreeInput(asRecord(input, "btree input"));
    const program = PROGRAM_BY_ALGO[run.algo];
    if (program === undefined) {
      return fail(
        "unknown_program",
        `the B+ tree oracle does not know program ${run.algo}`,
      );
    }
    if (program === "search" && parsed.target === undefined) {
      return fail("missing_target", "the search input needs a target");
    }
    if (program === "insert" && parsed.insert === undefined) {
      return fail("missing_insert", "the insert input needs an insert value");
    }

    const root = asInteger(run.final_state.root, "final_state.root");
    const nodes = parseNodes(run.final_state.nodes);
    const { byId, depth } = validateTree(nodes, root);

    const expectedKeys =
      program === "insert"
        ? sortedUnique([...parsed.keys, parsed.insert as number])
        : sortedUnique(parsed.keys);

    const leafKeys: number[] = [];
    for (const node of nodes) {
      if (node.leaf) {
        leafKeys.push(...node.keys);
      }
    }
    if (!sameNumbers(sortedUnique(leafKeys), expectedKeys)) {
      return resultMismatch(
        "key_set",
        "the leaf key set does not match the expected keys",
        expectedKeys,
        sortedUnique(leafKeys),
      );
    }

    if (program === "insert") {
      if (run.final_state.lastInserted !== parsed.insert) {
        return resultMismatch(
          "insert_result",
          "the inserted key is not recorded in the final state",
          parsed.insert,
          run.final_state.lastInserted,
        );
      }
    } else {
      const found =
        parsed.target !== undefined && parsed.keys.includes(parsed.target)
          ? parsed.target
          : null;
      if (run.final_state.foundKey !== found) {
        return resultMismatch(
          "search_result",
          "the search result does not match the key set",
          found,
          run.final_state.foundKey,
        );
      }
    }

    const visited = parseVisited(run.final_state.visited);
    validateVisited(byId, root, visited, depth, program === "search");
    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}

export { validateTree, sortedUnique };
