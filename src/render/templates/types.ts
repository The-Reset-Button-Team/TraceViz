import type { PrimitiveState } from "../primitives/types";

/**
 * Normalised scene models. A template renders one of these; the adapter in
 * `scene.ts` maps generic replay `State` onto them. No algorithm state is
 * computed here — only presentation fields are read.
 */

export type TemplateKind = "ArrayRow" | "LinkedList" | "StackQueue" | "Graph";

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

export type SceneView =
  | ArrayScene
  | LinkedListScene
  | StackQueueScene
  | GraphScene;
