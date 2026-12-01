import * as React from "react";
import { Cell } from "../primitives/Cell";
import { Label } from "../primitives/Label";
import { makeEntityId, resolvePoint } from "../primitives/geometry";
import type { Point } from "../primitives/types";
import { layoutFor } from "./layout";
import type { CellValue } from "./types";

export type BufferRowProps = {
  values: readonly CellValue[];
  capacity: number;
  origin?: Point | undefined;
  label?: string | undefined;
  reducedMotion?: boolean | undefined;
};

/**
 * The merge-sort buffer beneath the array. Layout is the ArrayRow geometry
 * memoised on capacity; cells use the `buffer:<i>` identity so they never
 * collide with source cells.
 */
function BufferRowImpl(props: BufferRowProps): React.ReactElement {
  const {
    values,
    capacity,
    origin,
    label = "merge buffer",
    reducedMotion,
  } = props;
  const layout = layoutFor("ArrayRow", capacity, origin === undefined ? {} : { origin });
  const halfWidth = layout.item.width / 2;

  return (
    <g data-template="BufferRow">
      <Label
        id="buffer:label"
        x={origin?.x ?? 0}
        y={(origin?.y ?? 0) - 12}
        text={label}
        anchor="start"
      />
      {Array.from({ length: capacity }, (_unused, index) => {
        const anchor = resolvePoint(
          layout.positions,
          makeEntityId("cell", index),
        );
        if (anchor === undefined) {
          return null;
        }
        const value = index < values.length ? (values[index] ?? null) : null;
        return (
          <Cell
            key={makeEntityId("buffer", index)}
            id={makeEntityId("buffer", index)}
            x={anchor.x - halfWidth}
            y={anchor.y - layout.item.height / 2}
            width={layout.item.width}
            height={layout.item.height}
            value={value}
            state={value === null ? "dimmed" : "idle"}
            reducedMotion={reducedMotion}
          />
        );
      })}
    </g>
  );
}

export const BufferRow = React.memo(BufferRowImpl);
