import type { PrimitiveState } from "../primitives/types";

/**
 * Normalised scene models. A template renders one of these; the adapter in
 * `scene.ts` maps generic replay `State` onto them. No algorithm state is
 * computed here — only presentation fields are read.
 */

export type TemplateKind =
  | "ArrayRow"
  | "LinkedList"
  | "StackQueue"
  | "Graph"
  | "Scheduler"
  | "Paging"
  | "BTree"
  | "Transactions";

export type CellValue = number | string | null;

export type ArrayItemView = {
  index: number;
  value: CellValue;
  state: PrimitiveState;
};

export type ArrayPointerView = {
  id: string;
  label: string;
  index: number;
  state: PrimitiveState;
};

export type ArrayScene = {
  kind: "ArrayRow";
  items: readonly ArrayItemView[];
  pointers: readonly ArrayPointerView[];
};

export type LinkedListNodeView = {
  id: string;
  value: CellValue;
  /** Stable id of the next node, or null. */
  next: string | null;
  unreachable: boolean;
  state: PrimitiveState;
};

export type LinkedListScene = {
  kind: "LinkedList";
  nodes: readonly LinkedListNodeView[];
  head: string | null;
};

export type StackQueueItemView = {
  id: string;
  value: CellValue;
  state: PrimitiveState;
};

export type StackQueueScene = {
  kind: "StackQueue";
  mode: "stack" | "queue";
  items: readonly StackQueueItemView[];
};

export type GraphNodeView = {
  id: string;
  label: string;
  state: PrimitiveState;
};

export type GraphEdgeView = {
  from: string;
  to: string;
  state: PrimitiveState;
};

export type GraphScene = {
  kind: "Graph";
  nodes: readonly GraphNodeView[];
  edges: readonly GraphEdgeView[];
};

export type SchedulerPhase = "new" | "ready" | "running" | "done";

export type SchedulerProcessView = {
  id: number;
  arrival: number;
  burst: number;
  remaining: number;
  phase: SchedulerPhase;
  state: PrimitiveState;
};

export type GanttBarView = {
  id: string;
  pid: number;
  start: number;
  end: number;
  state: PrimitiveState;
};

export type SchedulerScene = {
  kind: "Scheduler";
  time: number;
  quantum: number;
  processes: readonly SchedulerProcessView[];
  ready: readonly number[];
  current: number | null;
  gantt: readonly GanttBarView[];
  completed: readonly number[];
  makespan: number;
};

export type PagingFrameView = {
  index: number;
  page: number | null;
  state: PrimitiveState;
};

export type PagingScene = {
  kind: "Paging";
  frames: readonly PagingFrameView[];
  references: readonly number[];
  cursor: number;
  hits: number;
  faults: number;
  lastPage: number | null;
  evicted: number | null;
  lastFrame: number | null;
};

export type BTreeNodeView = {
  id: number;
  keys: readonly number[];
  children: readonly number[];
  leaf: boolean;
  state: PrimitiveState;
  activeKey: number | null;
};

export type BTreeEdgeView = {
  from: number;
  to: number;
  state: PrimitiveState;
};

export type BTreeSplitView = {
  node: number;
  sibling: number;
  promoted: number;
};

export type BTreeScene = {
  kind: "BTree";
  root: number;
  nodes: readonly BTreeNodeView[];
  edges: readonly BTreeEdgeView[];
  activeNode: number | null;
  activeKey: number | null;
  activeChild: number | null;
  foundKey: number | null;
  target: number | null;
  lastInserted: number | null;
  lastSplit: BTreeSplitView | null;
  visited: readonly number[];
};

export type TransactionOpView = {
  txn: number;
  op: "begin" | "read" | "write" | "lock" | "unlock" | "commit";
  variable: number | null;
  value: number | null;
};

export type TransactionParticipantView = {
  id: number;
  status: string;
  reads: number;
  writes: number;
  locks: readonly number[];
};

export type VariableView = {
  index: number;
  name: string;
  value: number;
  lockedBy: number | null;
};

export type ConflictView = {
  from: number;
  to: number;
  variable: number;
};

export type TransactionsScene = {
  kind: "Transactions";
  variables: readonly VariableView[];
  transactions: readonly TransactionParticipantView[];
  active: number | null;
  schedule: readonly TransactionOpView[];
  conflicts: readonly ConflictView[];
  serializable: boolean;
  lastOp: TransactionOpView | null;
};

export type SceneView =
  | ArrayScene
  | LinkedListScene
  | StackQueueScene
  | GraphScene
  | SchedulerScene
  | PagingScene
  | BTreeScene
  | TransactionsScene;
