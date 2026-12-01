import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { layoutFor, clearLayoutCache } from "./templates/layout";
import { sceneFromState } from "./templates/scene";
import { ArrayRow } from "./templates/ArrayRow";
import { LinkedList } from "./templates/LinkedList";
import { StackQueue } from "./templates/StackQueue";
import { Graph } from "./templates/Graph";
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
