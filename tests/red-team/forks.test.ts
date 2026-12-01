/**
 * Fork-tree attacks (agent catalogue: "Fork").
 *
 * Forks are values: parents never change, the branch cap holds, and a fork of a
 * failed run cannot corrupt the tree.
 */

import { describe, expect, it } from "vitest";
import type { Input, Run } from "../../src/vta/types";
import {
  MAX_LIVE_BRANCHES,
  createRoot,
  fork,
  pinRun,
  rerun,
  type RunTree,
} from "../../src/fork";
import { canonicalJson } from "../../src/vta/canonical";
import {
  appOptions,
  requirePack,
  requireProgram,
} from "./helpers";

const arrays = requirePack("arrays");
const bubble = requireProgram(arrays, "bubble_sort");

const INPUT: Input = { arr: [5, 4, 3, 2, 1] };
const OPTIONS = appOptions(arrays, bubble);

function root(tree: RunTree): Run {
  const run = tree.runs[tree.rootId];
  if (run === undefined) {
    throw new Error("test setup: tree has no root");
  }
  return run;
}

function added(before: RunTree, after: RunTree): Run | undefined {
  const id = Object.keys(after.runs).find((key) => before.runs[key] === undefined);
  return id === undefined ? undefined : after.runs[id];
}

function live(tree: RunTree): string[] {
  return tree.order.filter(
    (id) => id !== tree.rootId && tree.runs[id] !== undefined,
  );
}

function editedInput(input: Input, index: number, value: number): Input {
  const arr = input["arr"];
  if (!Array.isArray(arr)) {
    throw new Error("test setup: fixture input has no arr");
  }
  const next = [...(arr as number[])];
  next[index] = value;
  return { ...input, arr: next };
}

describe("forks: parents are immutable", () => {
  it("data, decision and code forks never write through to the parent", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const parent = root(tree);
    const beforeRun = canonicalJson(parent);
    const beforeEvents = canonicalJson(parent.events);
    const beforeTree = canonicalJson(tree.runs);

    fork(tree, parent.id, 0, { kind: "data", index: 0, value: 0 });
    fork(tree, parent.id, 0, { kind: "decision", atBuiltinCall: 0, returnValue: 0 });
    rerun(tree, parent.id, bubble.source);

    expect(canonicalJson(parent)).toBe(beforeRun);
    expect(canonicalJson(parent.events)).toBe(beforeEvents);
    expect(canonicalJson(tree.runs)).toBe(beforeTree);
  });

  it("a data fork equals a fresh run on the edited input", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const parent = root(tree);
    const edited = editedInput(INPUT, 2, 0);
    const fresh = createRoot(bubble.source, edited, OPTIONS);
    const freshRun = root(fresh);

    const forked = fork(tree, parent.id, 3, {
      kind: "data",
      index: 2,
      value: 0,
    });
    const branch = added(tree, forked);
    expect(branch).toBeDefined();
    if (branch === undefined) {
      return;
    }
    expect(branch.parent).toEqual({ runId: parent.id, seq: 3 });
    expect(canonicalJson(branch.input)).toBe(canonicalJson(edited));
    expect(canonicalJson(branch.events)).toBe(canonicalJson(freshRun.events));
    expect(canonicalJson(branch.initial_state)).toBe(
      canonicalJson(freshRun.initial_state),
    );
    expect(canonicalJson(branch.final_state)).toBe(
      canonicalJson(freshRun.final_state),
    );
  });
});

describe("forks: decision overrides", () => {
  it("overriding a builtin call that never happens is a no-op", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const parent = root(tree);
    const forked = fork(tree, parent.id, 0, {
      kind: "decision",
      atBuiltinCall: 99_999,
      returnValue: 1,
    });
    const branch = added(tree, forked);
    expect(branch).toBeDefined();
    if (branch === undefined) {
      return;
    }
    expect(canonicalJson(branch.events)).toBe(canonicalJson(parent.events));
    expect(branch.status).toBe(parent.status);
  });

  it("overriding call 0 changes the first event and nothing before it", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const parent = root(tree);
    const first = parent.events[0];
    expect(first?.type).toBe("compare");
    const original = first?.payload["result"];
    expect(typeof original).toBe("number");
    const forced = original === 1 ? 0 : 1;

    const forked = fork(tree, parent.id, 0, {
      kind: "decision",
      atBuiltinCall: 0,
      returnValue: forced,
    });
    const branch = added(tree, forked);
    expect(branch).toBeDefined();
    if (branch === undefined) {
      return;
    }
    expect(branch.events[0]?.payload["result"]).toBe(forced);
  });
});

describe("forks: out-of-range seq", () => {
  it("a seq past the last event stays fresh-run equivalent", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const parent = root(tree);
    const beyond = parent.events.length + 100;
    const edited = editedInput(INPUT, 1, 42);
    const freshRun = root(createRoot(bubble.source, edited, OPTIONS));

    const forked = fork(tree, parent.id, beyond, {
      kind: "data",
      index: 1,
      value: 42,
    });
    const branch = added(tree, forked);
    expect(branch).toBeDefined();
    if (branch === undefined) {
      return;
    }
    expect(branch.parent).toEqual({ runId: parent.id, seq: beyond });
    expect(canonicalJson(branch.events)).toBe(canonicalJson(freshRun.events));
  });

  it("rejects negative, fractional and non-numeric seq values", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const id = root(tree).id;
    for (const seq of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        fork(tree, id, seq, { kind: "data", index: 0, value: 0 }),
      ).toThrow();
    }
  });
});

describe("forks: failed parents and bad edits", () => {
  it("forks of an errored run stay errored and do not throw", () => {
    const tree = createRoot("let x = 1 / 0", INPUT, OPTIONS);
    const parent = root(tree);
    expect(parent.status).toBe("error");

    for (const edit of [
      { kind: "data" as const, index: 0, value: 7 },
      { kind: "decision" as const, atBuiltinCall: 0, returnValue: 1 },
    ]) {
      const forked = fork(tree, parent.id, 0, edit);
      const branch = added(tree, forked);
      expect(branch).toBeDefined();
      expect(branch?.status).toBe("error");
    }

    const rerunTree = rerun(tree, parent.id, bubble.source);
    expect(added(tree, rerunTree)).toBeDefined();
  });

  it("rejects a data edit outside the array and non-finite values", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const id = root(tree).id;
    expect(() =>
      fork(tree, id, 0, { kind: "data", index: 99, value: 1 }),
    ).toThrow();
    expect(() =>
      fork(tree, id, 0, { kind: "data", index: -1, value: 1 }),
    ).toThrow();
    expect(() =>
      fork(tree, id, 0, { kind: "data", index: 0, value: Number.NaN }),
    ).toThrow();
  });

  it("rejects a fork of an unknown run", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    expect(() =>
      fork(tree, "not-a-run", 0, { kind: "data", index: 0, value: 1 }),
    ).toThrow();
  });
});

describe("forks: branch cap", () => {
  it("100 rapid forks keep the live-branch cap and the root", () => {
    const tree = createRoot(bubble.source, INPUT, OPTIONS);
    const rootId = tree.rootId;
    let current = tree;
    let maxLive = 0;
    let errors = 0;
    for (let index = 0; index < 100; index += 1) {
      try {
        current = fork(current, rootId, 0, {
          kind: "data",
          index: index % 5,
          value: index,
        });
        maxLive = Math.max(maxLive, live(current).length);
      } catch {
        errors += 1;
      }
    }
    expect(errors).toBe(0);
    expect(maxLive).toBeLessThanOrEqual(MAX_LIVE_BRANCHES);
    expect(current.runs[rootId]).toBeDefined();
    expect(live(current).length).toBeLessThanOrEqual(MAX_LIVE_BRANCHES);
  });

  it("prunes the oldest non-pinned branch first", () => {
    let tree = createRoot(bubble.source, INPUT, OPTIONS);
    const rootId = tree.rootId;
    const ids: string[] = [];
    for (let index = 0; index < MAX_LIVE_BRANCHES; index += 1) {
      const before = tree;
      tree = fork(tree, rootId, 0, {
        kind: "data",
        index: index,
        value: 100 + index,
      });
      const run = added(before, tree);
      if (run === undefined) {
        throw new Error("fork did not add a run");
      }
      ids.push(run.id);
    }
    const before = tree;
    tree = fork(tree, rootId, 0, { kind: "data", index: 4, value: 200 });
    expect(added(before, tree)).toBeDefined();
    expect(live(tree)).toHaveLength(MAX_LIVE_BRANCHES);
    expect(tree.runs[ids[0] as string]).toBeUndefined();
  });

  it.fails("keeps the new branch when every live branch is pinned", () => {
    // ESCAPE: the cap is enforced by pruning the only unpinned (new) leaf, so
    // `fork` silently returns a tree without the run it just made.
    let tree = createRoot(bubble.source, INPUT, OPTIONS);
    const rootId = tree.rootId;
    for (let index = 0; index < MAX_LIVE_BRANCHES; index += 1) {
      const before = tree;
      tree = fork(tree, rootId, 0, {
        kind: "data",
        index: index,
        value: 50 + index,
      });
      const run = added(before, tree);
      if (run === undefined) {
        throw new Error("fork did not add a run");
      }
      tree = pinRun(tree, run.id);
    }
    const before = tree;
    const after = fork(tree, rootId, 0, { kind: "data", index: 0, value: 77 });
    expect(added(before, after)).toBeDefined();
  });
});
