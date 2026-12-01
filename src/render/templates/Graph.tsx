import * as React from "react";
import { Edge } from "../primitives/Edge";
import { Node } from "../primitives/Node";
import { makeEntityId } from "../primitives/geometry";
import type { EntityId, Point } from "../primitives/types";
import type { Layout } from "./layout";
import type { GraphScene } from "./types";

export type GraphProps = {
  scene: GraphScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
};

/**
 * Graph layout. Edges are drawn from node entity ids; a missing endpoint
 * renders nothing rather than a guessed coordinate.
 */
function GraphImpl(props: GraphProps): React.ReactElement {
  const { scene, layout, reducedMotion } = props;
  const positions: Record<EntityId, Point> = {};
  const radius = layout.item.width / 2;

  scene.nodes.forEach((node, index) => {
    const slot = layout.slots[index];
    if (slot !== undefined) {
      positions[makeEntityId("node", node.id)] = slot;
    }
  });

  return (
    <g data-template="Graph">
      {scene.edges.map((edge, index) => {
        if (edge.from === edge.to) {
          return null;
        }
        const edgeId = makeEntityId("edge", `${edge.from}->${edge.to}#${index}`);
        return (
          <Edge
            key={edgeId}
            id={edgeId}
            from={makeEntityId("node", edge.from)}
            to={makeEntityId("node", edge.to)}
            positions={positions}
            state={edge.state}
            trimFrom={radius}
            trimTo={radius}
            reducedMotion={reducedMotion}
          />
        );
      })}
      {scene.nodes.map((node, index) => {
        const slot = layout.slots[index];
        if (slot === undefined) {
          return null;
        }
        return (
          <Node
            key={makeEntityId("node", node.id)}
            id={makeEntityId("node", node.id)}
            x={slot.x}
            y={slot.y}
            value={node.label}
            shape="circle"
            width={layout.item.width}
            height={layout.item.height}
            state={node.state}
            reducedMotion={reducedMotion}
          />
        );
      })}
    </g>
  );
}

export const Graph = React.memo(GraphImpl);
