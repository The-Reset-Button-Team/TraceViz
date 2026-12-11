import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { layoutFor, clearLayoutCache } from "./templates/layout";
import {
  btreeSceneFromState,
  pagingSceneFromState,
  sceneFromState,
  schedulerSceneFromState,
  transactionsSceneFromState,
} from "./templates/scene";
import { ArrayRow } from "./templates/ArrayRow";
import { LinkedList } from "./templates/LinkedList";
import { StackQueue } from "./templates/StackQueue";
import { Graph } from "./templates/Graph";
import { Scheduler } from "./templates/Scheduler";
import { Paging } from "./templates/Paging";
import { BTree } from "./templates/BTree";
import { Transactions } from "./templates/Transactions";
import { BufferRow } from "./templates/BufferRow";
import { RangeBracket } from "./templates/RangeBracket";
import { CallStackStrip } from "./templates/CallStackStrip";
import { callStackAt } from "./templates/call-stack";
import type {
  ArrayScene,
  GraphScene,
  LinkedListScene,
  StackQueueScene,
} from "./templates/types";
import type { TraceEvent } from "../vta/types";

describe("layouts", () => {
  it("memoises by template and size", () => {
    clearLayoutCache();
    const first = layoutFor("ArrayRow", 6);
    const second = layoutFor("ArrayRow", 6);
    expect(first).toBe(second);
    expect(first.slots).toHaveLength(6);
    expect(first.entityIds[0]).toBe("cell:0");
  });

  it("graph layout places every node inside its bounds", () => {
    const layout = layoutFor("Graph", 5);
    expect(layout.slots).toHaveLength(5);
    for (const slot of layout.slots) {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.x).toBeLessThanOrEqual(layout.width);
      expect(slot.y).toBeGreaterThanOrEqual(0);
      expect(slot.y).toBeLessThanOrEqual(layout.height);
    }
  });

  it("stack layout stacks vertically and queue lays out horizontally", () => {
    const stack = layoutFor("StackQueue", 3, { mode: "stack" });
    const queue = layoutFor("StackQueue", 3, { mode: "queue" });
    expect(stack.slots[0]?.y).not.toBe(stack.slots[1]?.y);
    expect(queue.slots[0]?.y).toBe(queue.slots[1]?.y);
  });

  it("uses the 8px grid for stack gaps", () => {
    const stack = layoutFor("StackQueue", 3, { mode: "stack" });
    expect(stack.slots[1]!.y - stack.slots[0]!.y).toBe(36);
  });

  it("includes the inter-node gap in linked-list bounds", () => {
    const layout = layoutFor("LinkedList", 3);
    expect(layout.width).toBe(3 * 56 + 2 * 40);
    const last = layout.slots[2];
    expect(last).toBeDefined();
    expect(last!.x + layout.item.width / 2).toBeLessThanOrEqual(layout.width);
  });
});

describe("ArrayRow", () => {
  const scene: ArrayScene = {
    kind: "ArrayRow",
    items: [
      { index: 0, value: 3, state: "idle" },
      { index: 1, value: 1, state: "compare" },
      { index: 2, value: 2, state: "sorted" },
    ],
    pointers: [{ id: "ptr:i", label: "i", index: 1, state: "active" }],
  };

  it("keys cells by index and anchors pointers by entity id", () => {
    const html = renderToStaticMarkup(
      createElement(ArrayRow, {
        scene,
        layout: layoutFor("ArrayRow", scene.items.length),
      }),
    );
    expect(html).toContain('data-template="ArrayRow"');
    expect(html).toContain('data-entity-id="cell:0"');
    expect(html).toContain('data-entity-id="cell:2"');
    expect(html).toContain('data-target="cell:1"');
  });
});

describe("LinkedList", () => {
  const scene: LinkedListScene = {
    kind: "LinkedList",
    head: "1",
    nodes: [
      { id: "1", value: 5, next: "2", unreachable: false, state: "idle" },
      { id: "2", value: 7, next: null, unreachable: false, state: "idle" },
      { id: "3", value: 9, next: null, unreachable: true, state: "idle" },
    ],
  };

  it("draws arrows between node ids and flags unreachable nodes", () => {
    const html = renderToStaticMarkup(
      createElement(LinkedList, {
        scene,
        layout: layoutFor("LinkedList", scene.nodes.length),
      }),
    );
    expect(html).toContain('data-entity-id="arrow:1"');
    expect(html).toContain('data-to="node:2"');
    expect(html).toContain('data-state="unreachable"');
    expect(html).toContain(">unreachable<");
    expect(html).toContain('data-entity-id="ptr:head"');
  });
});

describe("scene adapter", () => {
  it("derives unreachable nodes from head + next links only", () => {
    const view = sceneFromState("LinkedList", {
      head: "1",
      nodes: {
        "1": { value: 5, next: "2" },
        "2": { value: 7, next: null },
        "3": { value: 9, next: null },
      },
    });
    expect(view.kind).toBe("LinkedList");
    if (view.kind === "LinkedList") {
      expect(view.nodes.find((node) => node.id === "3")?.unreachable).toBe(true);
      expect(view.nodes.find((node) => node.id === "1")?.unreachable).toBe(false);
    }
  });

  it("reads array values and sorted indices", () => {
    const view = sceneFromState("ArrayRow", { arr: [3, 1, 2], sorted: [2] });
    expect(view.kind).toBe("ArrayRow");
    if (view.kind === "ArrayRow") {
      expect(view.items.map((item) => item.value)).toEqual([3, 1, 2]);
      expect(view.items[2]?.state).toBe("sorted");
    }
  });

  it("maps active operand indices to highlighted cells and pointers", () => {
    const event: TraceEvent = {
      seq: 3,
      event_id: "e3",
      type: "compare",
      payload: { i: 0, j: 2 },
    };
    const view = sceneFromState(
      "ArrayRow",
      { arr: [3, 1, 2], active: [0, 2] },
      event,
    );
    expect(view.kind).toBe("ArrayRow");
    if (view.kind === "ArrayRow") {
      expect(view.items[0]?.state).toBe("compare");
      expect(view.items[1]?.state).toBe("idle");
      expect(view.items[2]?.state).toBe("compare");
      expect(view.pointers.map((pointer) => pointer.id)).toEqual([
        "ptr:active:0",
        "ptr:active:2",
      ]);
      expect(view.pointers.map((pointer) => pointer.label)).toEqual(["i", "j"]);
    }
  });

  it("falls back to the event payload operands when state.active is absent", () => {
    const event: TraceEvent = {
      seq: 1,
      event_id: "e1",
      type: "swap",
      payload: { i: 0, j: 1 },
    };
    const view = sceneFromState("ArrayRow", { arr: [2, 1] }, event);
    expect(view.kind).toBe("ArrayRow");
    if (view.kind === "ArrayRow") {
      expect(view.items[0]?.state).toBe("swap");
      expect(view.items[1]?.state).toBe("swap");
      expect(view.pointers.map((pointer) => pointer.label)).toEqual(["i", "j"]);
    }
  });

  it("prefers a non-empty stack over a declared empty queue", () => {
    const view = sceneFromState("StackQueue", { queue: [], stack: [1, 2] });
    expect(view.kind).toBe("StackQueue");
    if (view.kind === "StackQueue") {
      expect(view.mode).toBe("stack");
      expect(view.items.map((item) => item.value)).toEqual([1, 2]);
    }
  });

  it("prefers a non-empty queue over a declared empty stack", () => {
    const view = sceneFromState("StackQueue", { queue: [7], stack: [] });
    expect(view.kind).toBe("StackQueue");
    if (view.kind === "StackQueue") {
      expect(view.mode).toBe("queue");
      expect(view.items.map((item) => item.value)).toEqual([7]);
    }
  });
});

describe("StackQueue and Graph", () => {
  it("marks stack mode and queue mode", () => {
    const stackScene: StackQueueScene = {
      kind: "StackQueue",
      mode: "stack",
      items: [
        { id: "item:0", value: 1, state: "idle" },
        { id: "item:1", value: 2, state: "active" },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(StackQueue, {
        scene: stackScene,
        layout: layoutFor("StackQueue", 2, { mode: "stack" }),
      }),
    );
    expect(html).toContain('data-mode="stack"');
    expect(html).toContain(">top<");
  });

  it("renders one centred empty-container label instead of a (0,0) label", () => {
    const view = sceneFromState("StackQueue", { queue: [], stack: [] });
    expect(view.kind).toBe("StackQueue");
    if (view.kind !== "StackQueue") {
      return;
    }
    expect(view.items).toHaveLength(0);
    const html = renderToStaticMarkup(
      createElement(StackQueue, {
        scene: view,
        layout: layoutFor("StackQueue", 0, { mode: view.mode }),
        center: { x: 120, y: 48 },
      }),
    );
    expect(html).toContain("empty stack");
    expect(html).toContain("translate(120px, 48px)");
    expect(html).not.toContain("translate(0px, 0px)");
  });

  it("omits index labels for compact array rows", () => {
    const scene: ArrayScene = {
      kind: "ArrayRow",
      items: [{ index: 0, value: 99, state: "idle" }],
      pointers: [],
    };
    const withIndices = renderToStaticMarkup(
      createElement(ArrayRow, {
        scene,
        layout: layoutFor("ArrayRow", 1),
      }),
    );
    const withoutIndices = renderToStaticMarkup(
      createElement(ArrayRow, {
        scene,
        layout: layoutFor("ArrayRow", 1),
        showIndices: false,
      }),
    );
    expect(withIndices.match(/<text/g)?.length).toBe(2);
    expect(withoutIndices.match(/<text/g)?.length).toBe(1);
  });

  it("draws graph edges from node ids", () => {
    const graphScene: GraphScene = {
      kind: "Graph",
      nodes: [
        { id: "A", label: "A", state: "visit" },
        { id: "B", label: "B", state: "idle" },
      ],
      edges: [{ from: "A", to: "B", state: "idle" }],
    };
    const html = renderToStaticMarkup(
      createElement(Graph, {
        scene: graphScene,
        layout: layoutFor("Graph", 2),
      }),
    );
    expect(html).toContain('data-primitive="Edge"');
    expect(html).toContain('data-from="node:A"');
    expect(html).toContain('data-to="node:B"');
    expect(html).toContain('data-shape="circle"');
  });
});

describe("recursion visuals", () => {
  const events: TraceEvent[] = [
    {
      seq: 0,
      event_id: "e0",
      type: "call",
      payload: { fn: "mergeSort", depth: 0, range: { low: 0, high: 4 } },
    },
    {
      seq: 1,
      event_id: "e1",
      type: "call",
      payload: { fn: "mergeSort", depth: 1, range: [0, 2] },
    },
  ];

  it("builds the call stack from call/return events", () => {
    const frames = callStackAt(events, 1);
    expect(frames.map((frame) => frame.fn)).toEqual(["mergeSort", "mergeSort"]);
    expect(frames[1]?.depth).toBe(1);
    expect(frames[1]?.range).toEqual({ low: 0, high: 2 });
  });

  it("renders call frames with stable ids", () => {
    const html = renderToStaticMarkup(
      createElement(CallStackStrip, { frames: callStackAt(events, 1) }),
    );
    expect(html).toContain('data-template="CallStackStrip"');
    expect(html).toContain('data-entity-id="frame:e0"');
    expect(html).toContain("mergeSort");
  });

  it("renders a range bracket over cell ids", () => {
    const html = renderToStaticMarkup(
      createElement(RangeBracket, {
        id: "range:1",
        low: 1,
        high: 2,
        layout: layoutFor("ArrayRow", 4),
        label: "merge",
      }),
    );
    expect(html).toContain('data-primitive="RangeBracket"');
    expect(html).toContain('data-range="1..2"');
  });

  it("renders the merge buffer with buffer ids", () => {
    const html = renderToStaticMarkup(
      createElement(BufferRow, { values: [1, 3], capacity: 4 }),
    );
    expect(html).toContain('data-entity-id="buffer:0"');
    expect(html).toContain('data-entity-id="buffer:3"');
    expect(html).toContain("merge buffer");
  });
});

describe("systems templates", () => {
  it("renders the scheduler from replayed state", () => {
    const state = {
      time: 4,
      quantum: 2,
      processes: [
        { id: 1, arrival: 0, burst: 4, remaining: 2, state: "ready" },
        { id: 2, arrival: 1, burst: 3, remaining: 1, state: "running" },
      ],
      ready: [1],
      current: 2,
      gantt: [
        { pid: 1, start: 0, end: 2 },
        { pid: 2, start: 2, end: 3 },
      ],
      completed: [],
    };
    const scene = schedulerSceneFromState(state);
    const html = renderToStaticMarkup(
      createElement(Scheduler, {
        scene,
        layout: layoutFor("Scheduler", 2),
      }),
    );
    expect(html).toContain('data-template="Scheduler"');
    expect(html).toContain("CPU timeline");
    expect(html).toContain("P1");
  });

  it("renders paging frames and the reference strip", () => {
    const state = {
      frames: [1, 2, null],
      references: [1, 2, 3],
      cursor: 2,
      hits: 1,
      faults: 1,
      lastPage: 2,
      evicted: null,
      history: [{ page: 2, hit: true, frame: 1, evicted: null }],
    };
    const scene = pagingSceneFromState(state);
    const html = renderToStaticMarkup(
      createElement(Paging, {
        scene,
        layout: layoutFor("Paging", 3),
      }),
    );
    expect(html).toContain('data-template="Paging"');
    expect(html).toContain("Reference string");
    expect(html).toContain("frame 0");
  });

  it("renders a transaction schedule and its conflict verdict", () => {
    const state = {
      variables: [10, 20],
      active: 2,
      transactions: [
        { id: 1, status: "committed", reads: [], writes: [], locks: [] },
        { id: 2, status: "active", reads: [], writes: [], locks: [0] },
      ],
      locks: [2, null],
      schedule: [
        { txn: 1, op: "read", variable: 0, value: 10 },
        { txn: 2, op: "read", variable: 0, value: 10 },
        { txn: 1, op: "write", variable: 0, value: 11 },
        { txn: 2, op: "write", variable: 0, value: 11 },
      ],
      conflicts: [
        { from: 1, to: 2, variable: 0 },
        { from: 2, to: 1, variable: 0 },
      ],
    };
    const scene = transactionsSceneFromState(state);
    const html = renderToStaticMarkup(
      createElement(Transactions, {
        scene,
        layout: layoutFor("Transactions", 4),
      }),
    );
    expect(html).toContain('data-template="Transactions"');
    expect(html).toContain("Interleaved schedule");
    expect(html).toContain("Conflict cycle");
  });

  it("renders B+ tree nodes and child edges", () => {
    const state = {
      root: 2,
      nodes: [
        { id: 0, keys: [10, 20], children: [], leaf: true },
        { id: 1, keys: [30], children: [], leaf: true },
        { id: 2, keys: [30], children: [0, 1], leaf: false },
      ],
      visited: [2, 0],
      activeNode: 0,
      activeKey: 1,
      activeChild: null,
      foundKey: null,
      target: 20,
      lastInserted: null,
      lastSplit: null,
    };
    const scene = btreeSceneFromState(state);
    const html = renderToStaticMarkup(
      createElement(BTree, {
        scene,
        layout: layoutFor("BTree", 3),
      }),
    );
    expect(html).toContain('data-template="BTree"');
    expect(html).toContain("B+ tree index");
    expect(html).toContain("btree:node:0");
  });
});
