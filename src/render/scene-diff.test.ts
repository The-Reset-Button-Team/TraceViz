import { describe, expect, it } from "vitest";
import { diffScenes, diffStates } from "./scene-diff";
import type { Scene } from "./scene-diff";

describe("diffScenes", () => {
  it("returns only changed, added and removed entities", () => {
    const prev: Scene = [
      { id: "a", value: 1 },
      { id: "b", value: 2 },
      { id: "gone", value: 9 },
    ];
    const next: Scene = [
      { id: "a", value: 1 },
      { id: "b", value: 3 },
      { id: "c", value: 4 },
    ];
    const diff = diffScenes(prev, next);
    expect(diff.unchanged).toEqual(["a"]);
    expect(diff.changed).toEqual(["b"]);
    expect(diff.added).toEqual(["c"]);
    expect(diff.removed).toEqual(["gone"]);
    expect(diff.onlyChanged.map((entity) => entity.id)).toEqual(["b", "c"]);
  });

  it("treats key order as irrelevant", () => {
    const prev: Scene = [{ id: "a", x: 1, y: 2 }];
    const next: Scene = [{ id: "a", y: 2, x: 1 }];
    expect(diffScenes(prev, next).changed).toEqual([]);
  });
});

describe("diffStates", () => {
  it("reports changed, added and removed state keys", () => {
    const diff = diffStates(
      { arr: [1, 2], i: 0 },
      { arr: [1, 2], j: 1 },
    );
    expect(diff.changedKeys).toEqual([]);
    expect(diff.addedKeys).toEqual(["j"]);
    expect(diff.removedKeys).toEqual(["i"]);
  });
});
