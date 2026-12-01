import * as React from "react";
import { Arrow } from "../primitives/Arrow";
import { Badge } from "../primitives/Badge";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import { Pointer } from "../primitives/Pointer";
import { makeEntityId } from "../primitives/geometry";
import type { EntityId, Point, Positions } from "../primitives/types";
import type { Layout } from "./layout";
import type { LinkedListScene } from "./types";

export type LinkedListProps = {
  scene: LinkedListScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
};

/**
 * Singly linked list. `next` pointers are arrows between entity ids, so a
 * reassigned pointer keeps its own stable id. Nodes that cannot be reached
 * from `head` dim and carry an explicit "unreachable" badge (colour is not the
 * only signal).
 */
function LinkedListImpl(props: LinkedListProps): React.ReactElement {
  const { scene, layout, reducedMotion } = props;
  const positions: Record<EntityId, Point> = {};
  const halfWidth = layout.item.width / 2;

  scene.nodes.forEach((node, index) => {
    const slot = layout.slots[index];
    if (slot !== undefined) {
      positions[makeEntityId("node", node.id)] = slot;
    }
  });

  const pointerPositions: Positions = positions;
  const headPos = scene.head === null ? undefined : positions[makeEntityId("node", scene.head)];

  return (
    <g data-template="LinkedList">
      {scene.nodes.map((node, index) => {
        const slot = layout.slots[index];
        if (slot === undefined) {
          return null;
        }
        const nodeId = makeEntityId("node", node.id);
        const target =
          node.next === null ? undefined : makeEntityId("node", node.next);
        const state = node.unreachable ? "unreachable" : node.state;

        return (
          <g key={nodeId}>
            <Node
              id={nodeId}
              x={slot.x}
              y={slot.y}
              value={node.value}
              shape="box"
              width={layout.item.width}
              height={layout.item.height}
              state={state}
              reducedMotion={reducedMotion}
            />
            {target !== undefined && positions[target] !== undefined ? (
              <Arrow
                id={makeEntityId("arrow", node.id)}
                from={nodeId}
                to={target}
                positions={positions}
                state={node.unreachable ? "dimmed" : "idle"}
                trimFrom={halfWidth + 2}
                trimTo={halfWidth + 6}
                reducedMotion={reducedMotion}
              />
            ) : null}
            {target === undefined ? (
              <Label
                id={makeEntityId("null", node.id)}
                x={slot.x + halfWidth + 18}
                y={slot.y}
                text="null"
                mono
              />
            ) : null}
            {node.unreachable ? (
              <Badge
                id={makeEntityId("unreachable", node.id)}
                x={slot.x}
                y={slot.y + layout.item.height / 2 + 12}
                text="unreachable"
                tone="danger"
              />
            ) : null}
          </g>
        );
      })}
      {scene.head !== null && headPos !== undefined ? (
        <Pointer
          id="ptr:head"
          target={makeEntityId("node", scene.head)}
          positions={pointerPositions}
          label="head"
          reducedMotion={reducedMotion}
        />
      ) : null}
    </g>
  );
}

export const LinkedList = React.memo(LinkedListImpl);
