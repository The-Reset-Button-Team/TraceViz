import { describe, expect, it } from "vitest";
import { segmentKey, segmentKeyWith } from "./keys";
import {
  CINEMA_FPS,
  CINEMA_LAYOUT_VERSION,
  CINEMA_RENDERER_VERSION,
  CINEMA_SCHEMA_VERSION,
} from "./types";
import type { SegmentKeyInput } from "./types";

function keyInput(): SegmentKeyInput {
  return {
    schemaVersion: CINEMA_SCHEMA_VERSION,
    rendererVersion: CINEMA_RENDERER_VERSION,
    template: "ArrayRow",
    theme: "dark",
    layoutVersion: CINEMA_LAYOUT_VERSION,
    recipesHash: "recipes-hash",
    fps: CINEMA_FPS,
    width: 1_280,
    height: 720,
    stateBefore: { array: [3, 1, 2], sorted: [] },
    events: [
      { type: "compare", payload: { i: 0, j: 1, left: 3, right: 1 } },
    ],
  };
}

describe("segmentKey", () => {
  it("is a canonical SHA-256 hex digest", () => {
    expect(segmentKey(keyInput())).toMatch(/^[0-9a-f]{64}$/u);
  });

  it("returns the same key for the same state and events", () => {
    expect(segmentKey(keyInput())).toBe(segmentKey(keyInput()));
  });

  it("ignores object key insertion order", () => {
    const reordered = keyInput();
    const reorderedInput: SegmentKeyInput = {
      ...reordered,
      stateBefore: { sorted: [], array: [3, 1, 2] },
      events: [
        { payload: { right: 1, left: 3, j: 1, i: 0 }, type: "compare" },
      ],
    };
    expect(segmentKey(reorderedInput)).toBe(segmentKey(reordered));
  });

  it("changes when a renderer input changes", () => {
    const base = keyInput();
    expect(segmentKeyWith(base, { theme: "light" })).not.toBe(segmentKey(base));
    expect(segmentKeyWith(base, { fps: 60 })).not.toBe(segmentKey(base));
    expect(segmentKeyWith(base, { width: 1_920 })).not.toBe(segmentKey(base));
    expect(segmentKeyWith(base, { recipesHash: "other" })).not.toBe(
      segmentKey(base),
    );
  });

  it("changes when the state-before or events change", () => {
    const base = keyInput();
    expect(
      segmentKeyWith(base, { stateBefore: { array: [1, 3, 2], sorted: [] } }),
    ).not.toBe(segmentKey(base));
    expect(
      segmentKeyWith(base, {
        events: [{ type: "swap", payload: { i: 0, j: 1 } }],
      }),
    ).not.toBe(segmentKey(base));
  });

  it("has no run identity, so equal prefixes share a key", () => {
    const fromRunA = keyInput();
    const fromRunB = keyInput();
    expect(segmentKey(fromRunA)).toBe(segmentKey(fromRunB));
  });
});
