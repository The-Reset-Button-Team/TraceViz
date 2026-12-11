import * as React from "react";
import { Cell } from "../primitives/Cell";
import { Pointer } from "../primitives/Pointer";
import { makeEntityId } from "../primitives/geometry";
import type { EntityId, Positions } from "../primitives/types";
import type { Layout } from "./layout";
import type { ArrayScene } from "./types";

export type ArrayRowProps = {
  scene: ArrayScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
  /** Hide the above-cell index labels (used by the compact recursion strip). */
  showIndices?: boolean | undefined;
};

/**
 * Array layout. Cells are keyed by index (`cell:<i>`), so identity survives
 * value changes and swaps; only transform/opacity move.
 */
function ArrayRowImpl(props: ArrayRowProps): React.ReactElement {
  const { scene, layout, reducedMotion, showIndices = true } = props;
  const positions: Record<EntityId, { x: number; y: number }> = {};
  const halfWidth = layout.item.width / 2;

  scene.items.forEach((item) => {
    const slot = layout.slots[item.index];
    if (slot !== undefined) {
      positions[makeEntityId("cell", item.index)] = slot;
    }
  });

  const pointerPositions: Positions = positions;

  return (
    <g data-template="ArrayRow">
      {scene.items.map((item) => {
        const slot = layout.slots[item.index];
        if (slot === undefined) {
          return null;
        }
        return (
          <Cell
            key={makeEntityId("cell", item.index)}
            id={makeEntityId("cell", item.index)}
            x={slot.x - halfWidth}
            y={slot.y - layout.item.height / 2}
            width={layout.item.width}
            height={layout.item.height}
            value={item.value}
            index={showIndices ? item.index : undefined}
            state={item.state}
            reducedMotion={reducedMotion}
          />
        );
      })}
      {scene.pointers.map((pointer) => (
        <Pointer
          key={pointer.id}
          id={pointer.id}
          target={makeEntityId("cell", pointer.index)}
          positions={pointerPositions}
          label={pointer.label}
          state={pointer.state}
          reducedMotion={reducedMotion}
        />
      ))}
    </g>
  );
}

export const ArrayRow = React.memo(ArrayRowImpl);
