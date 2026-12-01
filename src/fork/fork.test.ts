/**
 * src/fork behaviour. The contract-level todos live in tests/fork/fork.test.ts
 * (validator-tester); these are the lane's own executable checks.
 */
import { describe, expect, it } from "vitest";
import { arraysPack } from "../packs/arrays";
import type { Run } from "../vta/types";
import type { Input } from "../vta/types";
import { canonicalJson, firstDivergence } from "../vta";
import {
  baselineRun,
  compareToBaseline,
  effectiveInput,
} from "./baseline";
import { runChecks } from "./checks";
import { explainFailure } from "./explain";
import { checksLabel, combineLabels, labelRun } from "./labels";
import {
  createRoot,
  executeRun,
  fork,
  pinRun,
  rerun,
  type RunTree,
} from "./tree";

const bubble = arraysPack.programs.find((entry) => entry.id === "bubble_sort");
if (bubble === undefined) {
  throw new Error("arrays pack is missing the bubble_sort program");
}
const insertion = arraysPack.programs.find(
  (entry) => entry.id === "insertion_sort",
);
if (insertion === undefined) {
  throw new Error("arrays pack is missing the insertion_sort program");
}

const INPUT: Input = { arr: [5, 4, 3, 2, 1] };
const ROOT_OPTIONS = { pack: arraysPack, algo: "bubble_sort" } as const;

function newRun(before: RunTree, after: RunTree): Run {
  const id = Object.keys(after.runs).find((key) => before.runs[key] === undefined);
  if (id === undefined) {
    throw new Error("fork produced no new run");
  }
  const run = after.runs[id];
  if (run === undefined) {
    throw new Error("fork run is missing from the tree");
  }
  return run;
}

function liveBranchIds(tree: RunTree): string[] {
  return tree.order.filter((id) => id !== tree.rootId && tree.runs[id] !== undefined);
}

describe("src/fork tree", () => {
  it("data fork equals a fresh run on the edited input", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");

    const edited: Input = { arr: [5, 4, 0, 2, 1] };
    const fresh = executeRun(bubble.source, edited, ROOT_OPTIONS);
    const forked = fork(tree, root.id, 0, {
      kind: "data",
      index: 2,
      value: 0,
    });
    const branch = newRun(tree, forked);

    expect(canonicalJson(branch.events)).toBe(canonicalJson(fresh.events));
    expect(canonicalJson(branch.initial_state)).toBe(
      canonicalJson(fresh.initial_state),
    );
    expect(canonicalJson(branch.final_state)).toBe(
      canonicalJson(fresh.final_state),
    );
    expect(branch.parent).toEqual({ runId: root.id, seq: 0 });
  });

  it("decision override changes only events at or after the overridden call", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");

    // Every builtin call emits exactly one event here, so event index == call.
    const callIndex = root.events.findIndex(
      (event, index) => index > 0 && event.type === "compare",
    );
    expect(callIndex).toBeGreaterThan(0);
    const current = root.events[callIndex]?.payload["result"];
    const forced = current === 1 ? -1 : 1;

    const forked = fork(tree, root.id, callIndex, {
      kind: "decision",
      atBuiltinCall: callIndex,
      returnValue: forced,
    });
    const branch = newRun(tree, forked);

    for (let index = 0; index < callIndex; index += 1) {
      expect(canonicalJson(branch.events[index]?.payload)).toBe(
        canonicalJson(root.events[index]?.payload),
      );
    }
    expect(branch.events[callIndex]?.payload["result"]).toBe(forced);
    expect(firstDivergence(root, branch)?.seq).toBe(callIndex);
  });

  it("forking never mutates the parent run or its events", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");
    const before = canonicalJson(root);
    const eventsBefore = canonicalJson(root.events);

    const forked = fork(tree, root.id, 2, {
      kind: "data",
      index: 0,
      value: 9,
    });

    expect(canonicalJson(tree.runs[root.id])).toBe(before);
    expect(canonicalJson(root.events)).toBe(eventsBefore);
    expect(newRun(tree, forked).id).not.toBe(root.id);
  });

  it("code fork restarts at step 0 and keeps the baseline lane", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");

    const forked = rerun(tree, root.id, insertion.source);
    const branch = newRun(tree, forked);

    expect(branch.program).toBe(insertion.source);
    expect(branch.parent).toEqual({ runId: root.id, seq: 0 });
    expect(branch.algo).toBe("insertion_sort");

    const baseline = baselineRun(branch, bubble, ROOT_OPTIONS);
    expect(canonicalJson(baseline.input)).toBe(
      canonicalJson(effectiveInput(branch)),
    );
    expect(compareToBaseline(branch, baseline)).not.toBeNull();
  });

  it("prunes the oldest non-pinned branch beyond four live branches", () => {
    let tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const rootId = tree.rootId;
    const ids: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const next = fork(tree, rootId, 0, {
        kind: "data",
        index,
        value: 0,
      });
      ids.push(newRun(tree, next).id);
      tree = next;
    }
    expect(liveBranchIds(tree)).toHaveLength(4);

    tree = pinRun(tree, ids[0] as string);
    const next = fork(tree, rootId, 0, { kind: "data", index: 4, value: 0 });
    const newest = newRun(tree, next);
    tree = next;

    expect(liveBranchIds(tree)).toHaveLength(4);
    expect(tree.runs[ids[0] as string]).toBeDefined();
    expect(tree.runs[ids[1] as string]).toBeUndefined();
    expect(tree.runs[newest.id]).toBeDefined();
  });

  it("labels never upgrade a weaker run", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");
    expect(labelRun(root, { reference: true })).toBe("Reference");
    expect(combineLabels("Reference", "Fails: bad swap @ step 3")).toBe(
      "Fails: bad swap @ step 3",
    );

    const stopped = executeRun(bubble.source, INPUT, {
      ...ROOT_OPTIONS,
      limits: { maxSteps: 5 },
    });
    expect(stopped.status).toBe("limit");
    expect(labelRun(stopped)).toBe("Stopped: step limit");

    const errored = executeRun("let x = 1 / 0", {});
    expect(errored.status).toBe("error");
    expect(labelRun(errored)).toMatch(/^Error: /);
  });
});

describe("src/fork checks and explanations", () => {
  it("checkRun passes the reference program on 50 seeded inputs", () => {
    const result = runChecks(bubble.source, arraysPack, {
      algo: "bubble_sort",
    });
    expect(result.ok).toBe(true);
    expect(result.passes).toBe(50);
    expect(checksLabel(result)).toBe("Passes checks (50 inputs)");
  });

  it("checkRun returns the first failing input and shrinks it", () => {
    const wrong = ["if n > 0 then", "  swap(0, n-1)", "end"].join("\n");
    const result = runChecks(wrong, arraysPack, { algo: "bubble_sort" });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.total).toBe(50);
    expect(result.passes).toBeLessThan(50);
    expect(result.error.message.length).toBeGreaterThan(0);
    expect(checksLabel(result)).toMatch(/^(Fails:|Error:|Stopped:)/);
    if (result.shrunk !== null) {
      expect(result.shrunk.error.code).toBe(result.error.code);
    }
  });

  it("explains a validator failure with a template naming the step", () => {
    const explained = explainFailure({
      code: "not_sorted",
      seq: 31,
      expected: [1, 2, 3],
      actual: [2, 1, 3],
    });
    expect(explained.step).toBe(31);
    expect(explained.sentence.startsWith("Step 31: ")).toBe(true);
    expect(explained.sentence).toContain("non-decreasing order");
    expect(explained.sentence).not.toContain("undefined");
    expect(explained.reason).not.toContain("Step");
  });
});
