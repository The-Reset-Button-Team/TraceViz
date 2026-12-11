import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Arrow,
  Badge,
  Cell,
  Edge,
  Label,
  Node,
  Pointer,
} from "./primitives";
import type { Positions } from "./primitives";

const positions: Positions = {
  "cell:0": { x: 10, y: 10 },
  "cell:1": { x: 50, y: 10 },
  "node:a": { x: 80, y: 40 },
  "node:b": { x: 160, y: 40 },
};

const HEX = /#[0-9a-f]{3,8}\b/i;

describe("primitives", () => {
  it("Cell exposes a stable entity id, value and semantic tokens", () => {
    const html = renderToStaticMarkup(
      createElement(Cell, {
        id: "cell:0",
        x: 0,
        y: 0,
        value: 4,
        index: 0,
      }),
    );
    expect(html).toContain('data-entity-id="cell:0"');
    expect(html).toContain('data-primitive="Cell"');
    expect(html).toContain("var(--surface)");
    expect(html).toContain(">4<");
    expect(html).not.toMatch(HEX);
  });

  it("Node renders a graph circle with an explicit shape", () => {
    const html = renderToStaticMarkup(
      createElement(Node, {
        id: "node:a",
        x: 80,
        y: 40,
        value: "A",
        shape: "circle",
      }),
    );
    expect(html).toContain('data-entity-id="node:a"');
    expect(html).toContain('data-primitive="Node"');
    expect(html).toContain('data-shape="circle"');
    expect(html).toContain("<circle");
  });

  it("Edge resolves both endpoints from entity ids", () => {
    const html = renderToStaticMarkup(
      createElement(Edge, {
        id: "edge:a->b",
        from: "node:a",
        to: "node:b",
        positions,
      }),
    );
    expect(html).toContain('data-from="node:a"');
    expect(html).toContain('data-to="node:b"');
    expect(html).toContain("<path");
    // Idle edges use the readable edge token, not the 1.25:1 border hairline.
    expect(html).toContain("var(--text-muted)");
    expect(html).toContain('role="img"');
  });

  it("Edge renders nothing when an endpoint is missing", () => {
    const html = renderToStaticMarkup(
      createElement(Edge, {
        id: "edge:a->z",
        from: "node:a",
        to: "node:z",
        positions,
      }),
    );
    expect(html).toBe("");
  });

  it("Arrow is directed and anchored to entity ids", () => {
    const html = renderToStaticMarkup(
      createElement(Arrow, {
        id: "arrow:a",
        from: "node:a",
        to: "node:b",
        positions,
        trimFrom: 20,
        trimTo: 20,
      }),
    );
    expect(html).toContain('data-primitive="Arrow"');
    expect(html).toContain("<polygon");
  });

  it("Pointer targets an entity id, not a coordinate", () => {
    const html = renderToStaticMarkup(
      createElement(Pointer, {
        id: "ptr:i",
        target: "cell:1",
        positions,
        label: "i",
      }),
    );
    expect(html).toContain('data-target="cell:1"');
    expect(html).toContain('data-entity-id="ptr:i"');
    expect(html).toContain('role="img"');
  });

  it("Label and Badge render text without decoration", () => {
    const label = renderToStaticMarkup(
      createElement(Label, { id: "label:1", x: 4, y: 4, text: "null", mono: true }),
    );
    expect(label).toContain('data-primitive="Label"');
    expect(label).toContain(">null<");

    const badge = renderToStaticMarkup(
      createElement(Badge, {
        id: "badge:1",
        x: 10,
        y: 10,
        text: "unreachable",
        tone: "danger",
      }),
    );
    expect(badge).toContain('data-primitive="Badge"');
    expect(badge).toContain('data-tone="danger"');
    expect(badge).toContain(">unreachable<");
    expect(badge).toContain('role="img"');
    expect(badge).not.toMatch(HEX);
  });

  it("uses strong text tokens and 4/8 radii on highlighted primitives", () => {
    const cell = renderToStaticMarkup(
      createElement(Cell, {
        id: "cell:0",
        x: 0,
        y: 0,
        value: 4,
        state: "active",
      }),
    );
    expect(cell).toContain("var(--accent-strong)");
    expect(cell).toContain('role="img"');

    const node = renderToStaticMarkup(
      createElement(Node, {
        id: "node:a",
        x: 0,
        y: 0,
        value: 1,
        shape: "box",
      }),
    );
    expect(node).toContain('rx="4"');
    expect(node).not.toContain('rx="6"');
  });
});
