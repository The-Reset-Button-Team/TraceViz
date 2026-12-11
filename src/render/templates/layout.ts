import { makeEntityId } from "../primitives/geometry";
import type { EntityId, Point, Positions } from "../primitives/types";
import type { TemplateKind } from "./types";

export type LayoutOptions = {
  origin?: Point;
  cellSize?: number;
  gap?: number;
  mode?: "stack" | "queue";
  radius?: number;
};

export type LayoutItem = {
  readonly width: number;
  readonly height: number;
};

export type Layout = {
  readonly kind: TemplateKind;
  readonly width: number;
  readonly height: number;
  /** Scene origin the layout was built at (used to centre empty containers). */
  readonly origin: Point;
  /** Element centres in order. */
  readonly slots: readonly Point[];
  /** Anchor map keyed by the layout's default entity ids. */
  readonly positions: Positions;
  readonly entityIds: readonly EntityId[];
  readonly item: LayoutItem;
};

const CELL = 36;
const CELL_GAP = 4;
const NODE_WIDTH = 56;
const NODE_HEIGHT = 36;
const NODE_GAP = 40;
const STACK_WIDTH = 80;
const STACK_HEIGHT = 28;
const STACK_GAP = 8;
const QUEUE_WIDTH = 64;
const QUEUE_HEIGHT = 32;
const QUEUE_GAP = 8;

const ORIGIN: Point = { x: 0, y: 0 };

const cache = new Map<string, Layout>();

function sizeOf(size: number): number {
  return Number.isFinite(size) && size > 0 ? Math.floor(size) : 0;
}

function keyOf(kind: TemplateKind, size: number, options: LayoutOptions): string {
  const origin = options.origin ?? ORIGIN;
  return [
    kind,
    size,
    origin.x,
    origin.y,
    options.cellSize ?? "",
    options.gap ?? "",
    options.mode ?? "",
    options.radius ?? "",
  ].join("|");
}

function positionsFrom(
  ids: readonly EntityId[],
  slots: readonly Point[],
): Positions {
  const positions: Record<EntityId, Point> = {};
  ids.forEach((id, index) => {
    const slot = slots[index];
    if (slot !== undefined) {
      positions[id] = slot;
    }
  });
  return positions;
}

function arrayRow(size: number, options: LayoutOptions): Layout {
  const cell = options.cellSize ?? CELL;
  const gap = options.gap ?? CELL_GAP;
  const origin = options.origin ?? ORIGIN;
  const slots: Point[] = [];
  const entityIds: EntityId[] = [];
  for (let i = 0; i < size; i += 1) {
    slots.push({
      x: origin.x + cell / 2 + i * (cell + gap),
      y: origin.y + cell / 2,
    });
    entityIds.push(makeEntityId("cell", i));
  }
  const width = size === 0 ? 0 : size * cell + (size - 1) * gap;
  return {
    kind: "ArrayRow",
    width,
    height: cell,
    origin,
    slots,
    positions: positionsFrom(entityIds, slots),
    entityIds,
    item: { width: cell, height: cell },
  };
}

function linkedList(size: number, options: LayoutOptions): Layout {
  const width = options.cellSize ?? NODE_WIDTH;
  const height = options.gap ?? NODE_HEIGHT;
  const pitch = width + NODE_GAP;
  const origin = options.origin ?? ORIGIN;
  const slots: Point[] = [];
  const entityIds: EntityId[] = [];
  for (let i = 0; i < size; i += 1) {
    slots.push({ x: origin.x + width / 2 + i * pitch, y: origin.y + height / 2 });
    entityIds.push(makeEntityId("node", i));
  }
  // Slots advance by NODE_GAP; the bounds must use the same pitch or the last
  // node is clipped by `width`.
  const total = size === 0 ? 0 : size * width + (size - 1) * NODE_GAP;
  return {
    kind: "LinkedList",
    width: total,
    height,
    origin,
    slots,
    positions: positionsFrom(entityIds, slots),
    entityIds,
    item: { width, height },
  };
}

function stackQueue(size: number, options: LayoutOptions): Layout {
  const mode = options.mode ?? "stack";
  const origin = options.origin ?? ORIGIN;
  const slots: Point[] = [];
  const entityIds: EntityId[] = [];

  if (mode === "queue") {
    const width = QUEUE_WIDTH;
    const height = QUEUE_HEIGHT;
    const gap = options.gap ?? QUEUE_GAP;
    for (let i = 0; i < size; i += 1) {
      slots.push({
        x: origin.x + width / 2 + i * (width + gap),
        y: origin.y + height / 2,
      });
      entityIds.push(makeEntityId("item", i));
    }
    const total = size === 0 ? 0 : size * width + (size - 1) * gap;
    return {
      kind: "StackQueue",
      width: total,
      height,
      origin,
      slots,
      positions: positionsFrom(entityIds, slots),
      entityIds,
      item: { width, height },
    };
  }

  const width = STACK_WIDTH;
  const height = STACK_HEIGHT;
  const gap = options.gap ?? STACK_GAP;
  for (let i = 0; i < size; i += 1) {
    slots.push({
      x: origin.x + width / 2,
      y: origin.y + height / 2 + i * (height + gap),
    });
    entityIds.push(makeEntityId("item", i));
  }
  const total = size === 0 ? 0 : size * height + (size - 1) * gap;
  return {
    kind: "StackQueue",
    width,
    height: total,
    origin,
    slots,
    positions: positionsFrom(entityIds, slots),
    entityIds,
    item: { width, height },
  };
}

function graph(size: number, options: LayoutOptions): Layout {
  const radius =
    options.radius ?? Math.min(180, Math.max(60, 40 + size * 14));
  const origin = options.origin ?? ORIGIN;
  const center = { x: origin.x + radius, y: origin.y + radius };
  const slots: Point[] = [];
  const entityIds: EntityId[] = [];
  for (let i = 0; i < size; i += 1) {
    const angle = size <= 1 ? 0 : (Math.PI * 2 * i) / size - Math.PI / 2;
    slots.push(
      size <= 1
        ? center
        : {
            x: center.x + radius * Math.cos(angle),
            y: center.y + radius * Math.sin(angle),
          },
    );
    entityIds.push(makeEntityId("node", i));
  }
  return {
    kind: "Graph",
    width: size === 0 ? 0 : radius * 2,
    height: size === 0 ? 0 : radius * 2,
    origin,
    slots,
    positions: positionsFrom(entityIds, slots),
    entityIds,
    item: { width: NODE_WIDTH, height: NODE_HEIGHT },
  };
}

function dashboard(
  kind: TemplateKind,
  size: number,
  options: LayoutOptions,
  width: number,
  height: number,
): Layout {
  const origin = options.origin ?? ORIGIN;
  return {
    kind,
    width,
    height: height + Math.max(0, size - 4) * 4,
    origin,
    slots: [],
    positions: {},
    entityIds: [],
    item: { width, height },
  };
}

function build(kind: TemplateKind, size: number, options: LayoutOptions): Layout {
  switch (kind) {
    case "ArrayRow":
      return arrayRow(size, options);
    case "LinkedList":
      return linkedList(size, options);
    case "StackQueue":
      return stackQueue(size, options);
    case "Graph":
      return graph(size, options);
    case "Scheduler":
      return dashboard(kind, size, options, 640, 320);
    case "Paging":
      return dashboard(kind, size, options, 600, 240);
    case "BTree":
      return dashboard(kind, size, options, 760, 400);
    case "Transactions":
      return dashboard(kind, size, options, 760, 280);
  }
}

/**
 * Memoised layout. Depends on structure only (template kind, element count and
 * static geometry options), never on the current event or values.
 */
export function layoutFor(
  kind: TemplateKind,
  size: number,
  options: LayoutOptions = {},
): Layout {
  const count = sizeOf(size);
  const key = keyOf(kind, count, options);
  const cached = cache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const layout = build(kind, count, options);
  cache.set(key, layout);
  return layout;
}

/** Test/introspection helper. */
export function clearLayoutCache(): void {
  cache.clear();
}
