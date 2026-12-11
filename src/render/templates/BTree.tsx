import * as React from "react";
import { useMemo } from "react";
import { Badge } from "../primitives/Badge";
import { Cell } from "../primitives/Cell";
import { Edge } from "../primitives/Edge";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import type { EntityId, Point } from "../primitives/types";
import type { Layout } from "./layout";
import type { BTreeScene } from "./types";

export type BTreeProps = {
  scene: BTreeScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
};

type Placement = {
  x: number;
  y: number;
  width: number;
  depth: number;
};

const KEY_WIDTH = 32;
const NODE_HEIGHT = 32;
const LEVEL_GAP = 86;
const SIBLING_GAP = 18;

function nodeWidthFor(keys: number): number {
  return Math.max(52, keys * KEY_WIDTH + 12);
}

/**
 * B+ tree stage: nodes are multi-key boxes laid out by level; edges attach to
 * the node entity ids. The search path and split markers come from the scene.
 */
function BTreeImpl(props: BTreeProps): React.ReactElement {
  const { scene, layout, reducedMotion } = props;
  const x0 = layout.origin.x + 16;
  const y0 = layout.origin.y + 44;
  const available = layout.width - 32;

  const placed = useMemo(() => {
    const byId = new Map(scene.nodes.map((node) => [node.id, node] as const));
    const memo = new Map<number, number>();
    function widthOf(id: number): number {
      const cached = memo.get(id);
      if (cached !== undefined) {
        return cached;
      }
      const node = byId.get(id);
      if (node === undefined) {
        return 0;
      }
      const own = nodeWidthFor(node.keys.length);
      if (node.children.length === 0) {
        memo.set(id, own);
        return own;
      }
      const children = node.children.reduce((sum, child, index) => {
        return sum + widthOf(child) + (index === 0 ? 0 : SIBLING_GAP);
      }, 0);
      const width = Math.max(own, children);
      memo.set(id, width);
      return width;
    }

    const positions = new Map<number, Placement>();
    function place(id: number, left: number, depth: number): void {
      const node = byId.get(id);
      if (node === undefined) {
        return;
      }
      const width = widthOf(id);
      const own = nodeWidthFor(node.keys.length);
      positions.set(id, {
        x: left + width / 2,
        y: y0 + depth * LEVEL_GAP,
        width: own,
        depth,
      });
      if (node.children.length === 0) {
        return;
      }
      let cursor = left + (width - node.children.reduce((sum, child, index) => {
        return sum + widthOf(child) + (index === 0 ? 0 : SIBLING_GAP);
      }, 0)) / 2;
      node.children.forEach((child, index) => {
        if (index > 0) {
          cursor += SIBLING_GAP;
        }
        place(child, cursor, depth + 1);
        cursor += widthOf(child);
      });
    }
    const total = widthOf(scene.root);
    place(scene.root, x0 + Math.max(0, (available - total) / 2), 0);
    return positions;
  }, [available, scene.nodes, scene.root, x0, y0]);

  const positions: Record<EntityId, Point> = {};
  for (const [id, placement] of placed) {
    positions[`btree:node:${id}`] = { x: placement.x, y: placement.y };
  }

  const nodeById = new Map(scene.nodes.map((node) => [node.id, node] as const));

  return (
    <g data-template="BTree">
      <Label
        id="btree:title"
        x={x0}
        y={layout.origin.y + 14}
        text="B+ tree index"
        anchor="start"
        mono
      />
      {scene.foundKey === null ? (
        <Label
          id="btree:query"
          x={x0 + available}
          y={layout.origin.y + 14}
          text={
            scene.target === null
              ? scene.lastInserted === null
                ? ""
                : `inserted ${scene.lastInserted}`
              : `target ${scene.target}`
          }
          anchor="end"
          mono
        />
      ) : (
        <Badge
          id="btree:found"
          x={x0 + available - 44}
          y={layout.origin.y + 14}
          text={`found ${scene.foundKey}`}
          tone="success"
        />
      )}

      {scene.edges.map((edge) => {
        const from = positions[`btree:node:${edge.from}`];
        const to = positions[`btree:node:${edge.to}`];
        if (from === undefined || to === undefined) {
          return null;
        }
        return (
          <Edge
            key={`${edge.from}->${edge.to}`}
            id={`btree:edge:${edge.from}->${edge.to}`}
            from={`btree:node:${edge.from}`}
            to={`btree:node:${edge.to}`}
            positions={positions}
            state={edge.state}
            trimFrom={NODE_HEIGHT / 2 + 2}
            trimTo={NODE_HEIGHT / 2 + 4}
            reducedMotion={reducedMotion}
          />
        );
      })}

      {scene.nodes.map((node) => {
        const placement = placed.get(node.id);
        if (placement === undefined) {
          return null;
        }
        const nodeId = `btree:node:${node.id}`;
        const left = placement.x - placement.width / 2;
        const top = placement.y - NODE_HEIGHT / 2;
        const split = scene.lastSplit;
        const isSplit =
          split !== null && (node.id === split.sibling || node.id === split.node);
        return (
          <g key={nodeId}>
            <Node
              id={nodeId}
              x={placement.x}
              y={placement.y}
              value={null}
              shape="box"
              width={placement.width}
              height={NODE_HEIGHT}
              state={node.state}
              reducedMotion={reducedMotion}
              ariaLabel={
                node.keys.length === 0
                  ? `Node ${node.id}, empty`
                  : `Node ${node.id}, keys ${node.keys.join(", ")}`
              }
            />
            {node.keys.length === 0 ? (
              <Label
                id={`btree:empty:${node.id}`}
                x={placement.x}
                y={placement.y}
                text="empty"
                mono
                fontSize={12}
              />
            ) : (
              node.keys.map((key, index) => {
                const keyState =
                  node.activeKey === index
                    ? "compare"
                    : split !== null && node.id === split.node && key === split.promoted
                      ? "swap"
                      : node.state;
                return (
                  <Cell
                    key={`${node.id}:${index}:${key}`}
                    id={`btree:key:${node.id}:${index}`}
                    x={left + 6 + index * KEY_WIDTH}
                    y={top + 1}
                    value={key}
                    width={KEY_WIDTH}
                    height={NODE_HEIGHT - 2}
                    state={keyState}
                    reducedMotion={reducedMotion}
                    ariaLabel={`Key ${key}`}
                  />
                );
              })
            )}
            {isSplit && split !== null ? (
              <Badge
                id={`btree:split:${node.id}`}
                x={placement.x}
                y={placement.y - NODE_HEIGHT / 2 - 12}
                text={node.id === split.node ? "split" : "new"}
                tone="accent"
              />
            ) : null}
          </g>
        );
      })}
      {nodeById.size === 0 ? (
        <Label id="btree:empty-tree" x={x0 + available / 2} y={y0} text="empty tree" />
      ) : null}
    </g>
  );
}

export const BTree = React.memo(BTreeImpl);
