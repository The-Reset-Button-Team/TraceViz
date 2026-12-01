import * as React from "react";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import { makeEntityId } from "../primitives/geometry";
import type { Point } from "../primitives/types";
import type { Layout } from "./layout";
import type { StackQueueScene } from "./types";

export type StackQueueProps = {
  scene: StackQueueScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
  /** Lane centre, used to centre the empty-container label. */
  center?: Point | undefined;
};

/**
 * Stack (vertical, bottom-up) or queue (horizontal, front-first). item ids come
 * from the scene so entries keep identity across push/pop where possible.
 */
function StackQueueImpl(props: StackQueueProps): React.ReactElement {
  const { scene, layout, reducedMotion, center } = props;
  const isStack = scene.mode === "stack";
  const count = scene.items.length;
  const emptyLabel: Point =
    center ?? {
      x: layout.origin.x + layout.item.width / 2,
      y: layout.origin.y + layout.item.height / 2,
    };

  return (
    <g data-template="StackQueue" data-mode={scene.mode}>
      {scene.items.map((item, index) => {
        const slotIndex = isStack ? count - 1 - index : index;
        const slot: Point | undefined = layout.slots[slotIndex];
        if (slot === undefined) {
          return null;
        }
        const isTop = isStack && index === count - 1;
        const isFront = !isStack && index === 0;
        return (
          <g key={makeEntityId("item", item.id)}>
            <Node
              id={makeEntityId("item", item.id)}
              x={slot.x}
              y={slot.y}
              value={item.value}
              shape="box"
              width={layout.item.width}
              height={layout.item.height}
              state={item.state}
              reducedMotion={reducedMotion}
            />
            {isTop || isFront ? (
              <Label
                id={makeEntityId("end", item.id)}
                x={slot.x + layout.item.width / 2 + 20}
                y={slot.y}
                text={isTop ? "top" : "front"}
                mono
              />
            ) : null}
          </g>
        );
      })}
      {scene.items.length === 0 ? (
        <Label
          id="stackqueue:empty"
          x={emptyLabel.x}
          y={emptyLabel.y}
          text={isStack ? "empty stack" : "empty queue"}
        />
      ) : null}
    </g>
  );
}

export const StackQueue = React.memo(StackQueueImpl);
