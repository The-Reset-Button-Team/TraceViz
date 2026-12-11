import * as React from "react";
import { Badge } from "../primitives/Badge";
import { Cell } from "../primitives/Cell";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import { COLORS } from "../tokens";
import type { Layout } from "./layout";
import type { PagingScene } from "./types";

export type PagingProps = {
  scene: PagingScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
};

/**
 * Page replacement stage: physical frames, the reference string and the hit /
 * fault counters. The frame cells are the authoritative state; the reference
 * strip only shows the walk.
 */
function PagingImpl(props: PagingProps): React.ReactElement {
  const { scene, layout, reducedMotion } = props;
  const x0 = layout.origin.x + 16;
  const width = layout.width - 32;
  const frameY = layout.origin.y + 52;
  const frameSize = 46;
  const frameGap = 10;
  const referenceY = frameY + frameSize + 58;
  const stripWidth = width;
  const cell = Math.max(14, Math.min(26, stripWidth / Math.max(scene.references.length, 1) - 4));
  const gap = Math.max(2, Math.min(6, (stripWidth - cell * scene.references.length) / Math.max(scene.references.length - 1, 1)));
  const stripStart = x0 + Math.max(0, (stripWidth - (cell * scene.references.length + gap * (scene.references.length - 1))) / 2);

  return (
    <g data-template="Paging">
      <Label
        id="paging:title"
        x={x0}
        y={layout.origin.y + 12}
        text="Frames"
        anchor="start"
        mono
      />
      <Badge
        id="paging:hits"
        x={x0 + width - 150}
        y={layout.origin.y + 12}
        text={`hits ${scene.hits}`}
        tone="success"
      />
      <Badge
        id="paging:faults"
        x={x0 + width - 56}
        y={layout.origin.y + 12}
        text={`faults ${scene.faults}`}
        tone={scene.faults > 0 ? "danger" : "neutral"}
      />
      {scene.frames.map((frame) => {
        const x = x0 + frame.index * (frameSize + frameGap);
        return (
          <g key={`frame:${frame.index}`}>
            <Cell
              id={`paging:frame:${frame.index}`}
              x={x}
              y={frameY}
              value={frame.page === null ? null : frame.page}
              width={frameSize}
              height={frameSize}
              state={frame.state}
              reducedMotion={reducedMotion}
              ariaLabel={`Frame ${frame.index}, page ${
                frame.page === null ? "empty" : frame.page
              }`}
            />
            <Label
              id={`paging:frame-label:${frame.index}`}
              x={x + frameSize / 2}
              y={frameY + frameSize + 14}
              text={`frame ${frame.index}`}
              mono
              fontSize={12}
            />
          </g>
        );
      })}
      {scene.frames.length === 0 ? (
        <Label
          id="paging:frames-empty"
          x={x0 + width / 2}
          y={frameY + frameSize / 2}
          text="no frames"
        />
      ) : null}

      <Label
        id="paging:ref-title"
        x={stripStart}
        y={referenceY - 30}
        text="Reference string"
        anchor="start"
        mono
      />
      <line
        x1={stripStart}
        y1={referenceY + cell / 2}
        x2={stripStart + cell * scene.references.length + gap * (scene.references.length - 1)}
        y2={referenceY + cell / 2}
        stroke={COLORS.border}
        strokeWidth={1}
      />
      {scene.references.map((page, index) => {
        const x = stripStart + index * (cell + gap);
        const isCurrent = index === scene.cursor - 1;
        return (
          <Node
            key={`ref:${index}:${page}`}
            id={`paging:ref:${index}`}
            x={x + cell / 2}
            y={referenceY}
            value={page}
            shape="box"
            width={cell}
            height={cell}
            state={isCurrent ? "active" : index < scene.cursor ? "visit" : "idle"}
            reducedMotion={reducedMotion}
            ariaLabel={`Reference ${index}: page ${page}`}
          />
        );
      })}
      {scene.lastPage === null ? null : (
        <Label
          id="paging:last-page"
          x={x0}
          y={referenceY + cell + 30}
          text={`last page ${scene.lastPage}${
            scene.evicted === null ? "" : `  ·  evicted ${scene.evicted}`
          }`}
          anchor="start"
          mono
          fontSize={12}
        />
      )}
    </g>
  );
}

export const Paging = React.memo(PagingImpl);
