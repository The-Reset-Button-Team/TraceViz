/**
 * B+ tree runtime.
 *
 * The learner program navigates the tree with pure queries. The insert event
 * names the leaf; the pack reducer performs the split and promote so every
 * B+ tree invariant is maintained in one place.
 */

import type { BuiltinSpec, Reducer } from "../types";
import type { EventType, Input, State } from "../../vta/types";
import { asInteger, argument, signOf, valueAt } from "../util";
import { btreeInput } from "./input";

export const BTREE_MAX_KEYS = 3;

export type BNode = {
  id: number;
  keys: number[];
  children: number[];
  leaf: boolean;
};

export type BTree = {
  root: number;
  nodes: BNode[];
};

export type BTreeState = {
  root: number;
  nodes: BNode[];
  nextId: number;
  target: number | null;
  insert: number | null;
  visited: number[];
  activeNode: number | null;
  activeKey: number | null;
  activeChild: number | null;
  foundKey: number | null;
  lastInserted: number | null;
  lastSplit: {
    node: number;
    sibling: number;
    promoted: number;
  } | null;
};

type SplitResult =
  | { split: false }
  | { split: true; promoted: number; right: number; nodeId: number };

function nodeAt(nodes: readonly BNode[], id: number): BNode {
  const node = nodes[id];
  if (node === undefined) {
    throw new Error(`B+ tree node ${String(id)} does not exist`);
  }
  return node;
}

function partition<T>(
  items: readonly T[],
  max: number,
  min: number,
): T[][] {
  const groups: T[][] = [];
  let index = 0;
  while (index < items.length) {
    const remaining = items.length - index;
    let size = Math.min(max, remaining);
    if (remaining - size === 1 && size > min) {
      size -= 1;
    }
    groups.push(items.slice(index, index + size));
    index += size;
  }
  return groups;
}

export function buildTree(keys: readonly number[]): BTree {
  const sorted = [...new Set(keys)].sort((left, right) => left - right);
  const nodes: BNode[] = [];
  if (sorted.length === 0) {
    nodes.push({ id: 0, keys: [], children: [], leaf: true });
    return { root: 0, nodes };
  }

  const leaves = partition(sorted, BTREE_MAX_KEYS, 1).map((group) => {
    const id = nodes.length;
    nodes.push({ id, keys: [...group], children: [], leaf: true });
    return id;
  });

  let level = leaves;
  while (level.length > 1) {
    const groups = partition(level, BTREE_MAX_KEYS + 1, 2);
    const next: number[] = [];
    for (const group of groups) {
      const id = nodes.length;
      const keys = group
        .slice(1)
        .map((childId) => nodeAt(nodes, childId).keys[0] as number);
      nodes.push({ id, keys, children: [...group], leaf: false });
      next.push(id);
    }
    level = next;
  }

  return { root: level[0] as number, nodes };
}

export function childIndexFor(node: BNode, key: number): number {
  const index = node.keys.findIndex((candidate) => candidate > key);
  return index < 0 ? node.keys.length : index;
}

export function childFor(tree: BTree, nodeId: number, key: number): number {
  const node = nodeAt(tree.nodes, nodeId);
  if (node.leaf) {
    throw new Error("a leaf has no child to descend into");
  }
  const child = node.children[childIndexFor(node, key)];
  if (child === undefined) {
    throw new Error("B+ tree node has no matching child");
  }
  return child;
}

export function leafFor(tree: BTree, key: number): number {
  let id = tree.root;
  let guard = 0;
  while (!nodeAt(tree.nodes, id).leaf && guard < 64) {
    id = childFor(tree, id, key);
    guard += 1;
  }
  return id;
}

function cloneTree(tree: BTree): BTree {
  return {
    root: tree.root,
    nodes: tree.nodes.map((node) => ({
      ...node,
      keys: [...node.keys],
      children: [...node.children],
    })),
  };
}

function insertRec(nodes: BNode[], nodeId: number, key: number): SplitResult {
  const node = nodeAt(nodes, nodeId);
  if (node.leaf) {
    if (!node.keys.includes(key)) {
      const at = childIndexFor(node, key);
      node.keys.splice(at, 0, key);
    }
    if (node.keys.length <= BTREE_MAX_KEYS) {
      return { split: false };
    }
    const mid = Math.floor(node.keys.length / 2);
    const rightKeys = node.keys.slice(mid);
    node.keys = node.keys.slice(0, mid);
    const rightId = nodes.length;
    nodes.push({ id: rightId, keys: rightKeys, children: [], leaf: true });
    return {
      split: true,
      promoted: rightKeys[0] as number,
      right: rightId,
      nodeId,
    };
  }

  const childIndex = childIndexFor(node, key);
  const child = node.children[childIndex];
  if (child === undefined) {
    throw new Error("B+ tree node has no matching child");
  }
  const result = insertRec(nodes, child, key);
  if (!result.split) {
    return { split: false };
  }
  node.keys.splice(childIndex, 0, result.promoted);
  node.children.splice(childIndex + 1, 0, result.right);
  if (node.keys.length <= BTREE_MAX_KEYS) {
    return { split: false };
  }
  const mid = Math.floor(node.keys.length / 2);
  const promoted = node.keys[mid] as number;
  const rightKeys = node.keys.slice(mid + 1);
  const rightChildren = node.children.slice(mid + 1);
  node.keys = node.keys.slice(0, mid);
  node.children = node.children.slice(0, mid + 1);
  const rightId = nodes.length;
  nodes.push({
    id: rightId,
    keys: rightKeys,
    children: rightChildren,
    leaf: false,
  });
  return { split: true, promoted, right: rightId, nodeId };
}

export type InsertResult = {
  tree: BTree;
  inserted: boolean;
  split: BTreeState["lastSplit"];
};

export function insertIntoTree(tree: BTree, key: number): InsertResult {
  const next = cloneTree(tree);
  const inserted = !nodeAt(next.nodes, leafFor(next, key)).keys.includes(key);
  const result = insertRec(next.nodes, next.root, key);
  let root = next.root;
  let split: BTreeState["lastSplit"] = null;
  if (result.split) {
    split = {
      node: result.nodeId,
      sibling: result.right,
      promoted: result.promoted,
    };
    const rootId = next.nodes.length;
    next.nodes.push({
      id: rootId,
      keys: [result.promoted],
      children: [root, result.right],
      leaf: false,
    });
    root = rootId;
  }
  return { tree: { root, nodes: next.nodes }, inserted, split };
}

function asTreeState(state: State): BTreeState {
  return state as unknown as BTreeState;
}

function treeOf(state: BTreeState): BTree {
  return { root: state.root, nodes: state.nodes };
}

function keyArgument(args: readonly unknown[], index: number, label: string): number {
  return asInteger(argument(args, index, label), `${label} argument ${String(index)}`);
}

export function initBTreeState(input: Input): State {
  const parsed = btreeInput(input);
  const tree = buildTree(parsed.keys);
  return {
    root: tree.root,
    nodes: tree.nodes,
    nextId: tree.nodes.length,
    target: parsed.target ?? null,
    insert: parsed.insert ?? null,
    visited: [],
    activeNode: null,
    activeKey: null,
    activeChild: null,
    foundKey: null,
    lastInserted: null,
    lastSplit: null,
  };
}

export const btreeBuiltins: readonly BuiltinSpec[] = [
  {
    name: "root",
    arity: 0,
    eventType: null,
    compute(state) {
      return { payload: {}, returnValue: asTreeState(state).root };
    },
  },
  {
    name: "key_count",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "key_count");
      return {
        payload: {},
        returnValue: nodeAt(asTreeState(state).nodes, nodeId).keys.length,
      };
    },
  },
  {
    name: "key_at",
    arity: 2,
    eventType: null,
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "key_at");
      const index = keyArgument(args, 1, "key_at");
      const node = nodeAt(asTreeState(state).nodes, nodeId);
      return {
        payload: {},
        returnValue: valueAt(node.keys, index, "node keys"),
      };
    },
  },
  {
    name: "is_leaf",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "is_leaf");
      return {
        payload: {},
        returnValue: nodeAt(asTreeState(state).nodes, nodeId).leaf ? 1 : 0,
      };
    },
  },
  {
    name: "child_count",
    arity: 1,
    eventType: null,
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "child_count");
      return {
        payload: {},
        returnValue: nodeAt(asTreeState(state).nodes, nodeId).children.length,
      };
    },
  },
  {
    name: "child_at",
    arity: 2,
    eventType: null,
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "child_at");
      const index = keyArgument(args, 1, "child_at");
      const node = nodeAt(asTreeState(state).nodes, nodeId);
      return {
        payload: {},
        returnValue: valueAt(node.children, index, "node children"),
      };
    },
  },
  {
    name: "target_value",
    arity: 0,
    eventType: null,
    compute(state) {
      const target = asTreeState(state).target;
      if (target === null) {
        throw new Error("this program needs an input target");
      }
      return { payload: {}, returnValue: target };
    },
  },
  {
    name: "insert_value",
    arity: 0,
    eventType: null,
    compute(state) {
      const insert = asTreeState(state).insert;
      if (insert === null) {
        throw new Error("this program needs an input insert value");
      }
      return { payload: {}, returnValue: insert };
    },
  },
  {
    name: "visit_node",
    arity: 1,
    eventType: "read",
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "visit_node");
      const node = nodeAt(asTreeState(state).nodes, nodeId);
      return {
        payload: { index: nodeId, value: node.keys.length },
        returnValue: null,
      };
    },
  },
  {
    name: "compare_key",
    arity: 3,
    eventType: "compare",
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "compare_key");
      const index = keyArgument(args, 1, "compare_key");
      const target = keyArgument(args, 2, "compare_key");
      const node = nodeAt(asTreeState(state).nodes, nodeId);
      const key = valueAt(node.keys, index, "node keys");
      return {
        payload: {
          i: nodeId,
          j: index,
          left: key,
          right: target,
          result: signOf(key, target),
        },
        returnValue: signOf(key, target),
      };
    },
  },
  {
    name: "child_for",
    arity: 2,
    eventType: "probe",
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "child_for");
      const key = keyArgument(args, 1, "child_for");
      const tree = treeOf(asTreeState(state));
      const child = childFor(tree, nodeId, key);
      return {
        payload: { mid: nodeId, value: child, target: key, result: 0 },
        returnValue: child,
      };
    },
  },
  {
    name: "found_key",
    arity: 1,
    eventType: "found",
    compute(_state, args) {
      const key = keyArgument(args, 0, "found_key");
      return { payload: { index: key }, returnValue: null };
    },
  },
  {
    name: "not_found_key",
    arity: 0,
    eventType: "not_found",
    compute() {
      return { payload: {}, returnValue: null };
    },
  },
  {
    name: "insert_key",
    arity: 2,
    eventType: "write",
    compute(state, args) {
      const nodeId = keyArgument(args, 0, "insert_key");
      const key = keyArgument(args, 1, "insert_key");
      const node = nodeAt(asTreeState(state).nodes, nodeId);
      if (!node.leaf) {
        throw new Error("insert_key needs a leaf node");
      }
      return {
        payload: {
          index: nodeId,
          old_value: node.keys.length,
          new_value: key,
        },
        returnValue: null,
      };
    },
  },
];

export const btreeReducers: Partial<Record<EventType, Reducer>> = {
  read(state, event) {
    const current = asTreeState(state);
    const nodeId = asInteger(event.payload.index, "read.index");
    const count = asInteger(event.payload.value, "read.value");
    const node = nodeAt(current.nodes, nodeId);
    if (node.keys.length !== count) {
      throw new Error("visit_node key count does not match the tree");
    }
    current.activeNode = nodeId;
    current.activeKey = null;
    current.activeChild = null;
    if (!current.visited.includes(nodeId)) {
      current.visited.push(nodeId);
    }
    return { ...current };
  },
  compare(state, event) {
    const current = asTreeState(state);
    const nodeId = asInteger(event.payload.i, "compare.i");
    const index = asInteger(event.payload.j, "compare.j");
    const left = asInteger(event.payload.left, "compare.left");
    const right = asInteger(event.payload.right, "compare.right");
    const node = nodeAt(current.nodes, nodeId);
    const key = valueAt(node.keys, index, "node keys");
    if (key !== left || signOf(left, right) !== event.payload.result) {
      throw new Error("compare_key does not match the tree");
    }
    current.activeNode = nodeId;
    current.activeKey = index;
    current.activeChild = null;
    return { ...current };
  },
  probe(state, event) {
    const current = asTreeState(state);
    const nodeId = asInteger(event.payload.mid, "probe.mid");
    const child = asInteger(event.payload.value, "probe.value");
    const target = asInteger(event.payload.target, "probe.target");
    const node = nodeAt(current.nodes, nodeId);
    if (!node.children.includes(child)) {
      throw new Error("child_for chose a child that is not attached");
    }
    const expected = childFor(treeOf(current), nodeId, target);
    if (expected !== child) {
      throw new Error("child_for chose the wrong child");
    }
    current.activeNode = nodeId;
    current.activeKey = null;
    current.activeChild = child;
    return { ...current };
  },
  found(state, event) {
    const current = asTreeState(state);
    current.foundKey = asInteger(event.payload.index, "found.index");
    return { ...current };
  },
  not_found(state) {
    const current = asTreeState(state);
    current.foundKey = null;
    return { ...current };
  },
  write(state, event) {
    const current = asTreeState(state);
    const nodeId = asInteger(event.payload.index, "write.index");
    const oldValue = asInteger(event.payload.old_value, "write.old_value");
    const key = asInteger(event.payload.new_value, "write.new_value");
    const node = nodeAt(current.nodes, nodeId);
    if (!node.leaf) {
      throw new Error("insert_key must write to a leaf");
    }
    if (node.keys.length !== oldValue) {
      throw new Error("insert_key leaf key count is stale");
    }
    if (leafFor(treeOf(current), key) !== nodeId) {
      throw new Error("insert_key wrote to the wrong leaf");
    }
    const result = insertIntoTree(treeOf(current), key);
    current.root = result.tree.root;
    current.nodes = result.tree.nodes;
    current.nextId = result.tree.nodes.length;
    current.lastInserted = key;
    current.lastSplit = result.split;
    current.activeNode = nodeId;
    current.activeKey = null;
    current.activeChild = null;
    return { ...current };
  },
};

export { treeOf };
