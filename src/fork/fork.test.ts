/**
 * src/fork behaviour. The contract-level todos live in tests/fork/fork.test.ts
 * (validator-tester); these are the lane's own executable checks.
 */
import { describe, expect, it } from "vitest";
import { arraysPack } from "../packs/arrays";
import { linkedListPack } from "../packs/linked_list";
import { stackQueuePack } from "../packs/stack_queue";
import type { Input, Run, ValidationResult } from "../vta/types";
import { canonicalJson, firstDivergence } from "../vta";
import {
  baselineLanes,
  baselineRun,
  compareToBaseline,
  effectiveInput,
  preEditBaseline,
} from "./baseline";
import { runChecks } from "./checks";
import { explainFailure } from "./explain";
import {
  checksLabel,
  combineLabels,
  failureLabel,
  labelFor,
  labelRun,
} from "./labels";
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

  it("reuses the parent prefix up to the nearest checkpoint for a data fork", () => {
    const longInput: Input = {
      arr: Array.from({ length: 16 }, (_, index) => 15 - index),
    };
    const tree = createRoot(bubble.source, longInput, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");
    const before = canonicalJson(root);

    const forked = fork(tree, root.id, 60, {
      kind: "data",
      index: 0,
      value: 99,
    });
    const branch = newRun(tree, forked);

    // 60 is in the second checkpoint window: the prefix through event 50 is
    // the parent's, verbatim.
    expect(canonicalJson(branch.events.slice(0, 50))).toBe(
      canonicalJson(root.events.slice(0, 50)),
    );
    const divergence = firstDivergence(root, branch);
    expect(divergence).not.toBeNull();
    expect(divergence?.seq).toBe(50);
    expect((divergence?.seq ?? 0) >= 50).toBe(true);

    // The edit is encoded at the checkpoint so replay stays valid.
    const write = branch.events[50];
    expect(write?.type).toBe("write");
    expect(write?.payload["index"]).toBe(0);
    expect(write?.payload["new_value"]).toBe(99);
    expect(branch.parent).toEqual({ runId: root.id, seq: 60 });
    expect(branch.overrides).toEqual([
      ...root.overrides,
      { kind: "data", atSeq: 60, index: 0, value: 99 },
    ]);
    expect(canonicalJson(root)).toBe(before);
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

  it("never drops the new branch when every live branch is pinned", () => {
    let tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const rootId = tree.rootId;
    const pinned: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const next = fork(tree, rootId, 0, {
        kind: "data",
        index,
        value: 50 + index,
      });
      const branch = newRun(tree, next);
      pinned.push(branch.id);
      tree = pinRun(next, branch.id);
    }

    const after = fork(tree, rootId, 0, {
      kind: "data",
      index: 0,
      value: 77,
    });
    const added = newRun(tree, after);

    expect(after.runs[added.id]).toBeDefined();
    for (const id of pinned) {
      expect(after.runs[id]).toBeDefined();
    }
    expect(after.pinned).toEqual(expect.arrayContaining(pinned));
  });

  it("exposes both the contract and pre-edit baselines", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");

    const forked = fork(tree, root.id, 2, {
      kind: "data",
      index: 0,
      value: 9,
    });
    const branch = newRun(tree, forked);

    expect(preEditBaseline(branch, root)).toBe(root);
    expect(preEditBaseline(root, undefined)).toBeNull();

    const lanes = baselineLanes(branch, bubble, ROOT_OPTIONS, root);
    expect(lanes.previous).toBe(root);
    expect(canonicalJson(lanes.reference.input)).toBe(
      canonicalJson(effectiveInput(branch)),
    );
    expect(compareToBaseline(branch, lanes.previous as Run)).not.toBeNull();

    const codeFork = rerun(tree, root.id, insertion.source);
    const codeBranch = newRun(tree, codeFork);
    expect(preEditBaseline(codeBranch, root)).toBeNull();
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

  it("makes no success claim without evidence", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");

    const neutral = labelRun(root);
    expect(neutral).toBe("Not checked");
    expect(checksLabel({ ok: true, passes: 0, total: 0 })).toBe("Not checked");

    // Neutral is an identity: it never upgrades or downgrades another label.
    expect(combineLabels(neutral, "Reference")).toBe("Reference");
    expect(combineLabels("Reference", neutral)).toBe("Reference");
    expect(combineLabels(neutral, "Fails: bad @ step 1")).toBe(
      "Fails: bad @ step 1",
    );
    expect(combineLabels("Passes checks (50 inputs)", neutral)).toBe(
      "Passes checks (50 inputs)",
    );
  });

  it("folds validation evidence into the label", () => {
    const tree = createRoot(bubble.source, INPUT, ROOT_OPTIONS);
    const root = tree.runs[tree.rootId];
    if (root === undefined) throw new Error("no root");
    const passing = { ok: true, passes: 50, total: 50 } as const;
    const invalid: ValidationResult = {
      ok: false,
      stage: "replay",
      code: "compare_pre_state",
      seq: 0,
      message: "compare pre-state mismatch",
    };

    expect(labelRun(root, { reference: true, validation: invalid })).toMatch(
      /^Fails: .+ @ step 1$/,
    );
    expect(labelRun(root, { checks: passing, validation: invalid })).toMatch(
      /^Fails: /,
    );
    expect(labelRun(root, { validation: { ok: true } })).toBe("Not checked");
    expect(labelRun(root, { reference: true, validation: { ok: true } })).toBe(
      "Reference",
    );
    expect(labelFor({ kind: "validation", result: invalid })).toMatch(
      /^Fails: /,
    );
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

  it("passes the pack's builtins and reducers into checks", () => {
    const pushPop = stackQueuePack.programs.find(
      (program) => program.id === "stack_push_pop",
    );
    if (pushPop === undefined) throw new Error("missing stack_push_pop");
    expect(
      runChecks(pushPop.source, stackQueuePack, {
        algo: pushPop.id,
        shrink: false,
      }).ok,
    ).toBe(true);

    const reverse = linkedListPack.programs.find(
      (program) => program.id === "linked_list_reverse",
    );
    if (reverse === undefined) throw new Error("missing linked_list_reverse");
    expect(
      runChecks(reverse.source, linkedListPack, {
        algo: reverse.id,
        shrink: false,
      }).ok,
    ).toBe(true);

    const search = arraysPack.programs.find(
      (program) => program.id === "binary_search",
    );
    if (search === undefined) throw new Error("missing binary_search");
    expect(
      runChecks(search.source, arraysPack, {
        algo: search.id,
        shrink: false,
      }).ok,
    ).toBe(true);
  });

  it("shuffles sorting inputs so a compare-only sort cannot pass", () => {
    const compareOnly = [
      "for end from n-1 down to 1 do",
      "  for i from 0 to end-1 do",
      "    compare(i, i + 1)",
      "  end",
      "end",
    ].join("\n");
    const result = runChecks(compareOnly, arraysPack, {
      algo: "bubble_sort",
      shrink: false,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("not_sorted");
    }
  });

  it("explains a validator failure with a template naming the step", () => {
    const explained = explainFailure({
      code: "not_sorted",
      seq: 31,
      expected: [1, 2, 3],
      actual: [2, 1, 3],
    });
    expect(explained.step).toBe(32);
    expect(explained.sentence.startsWith("Step 32: ")).toBe(true);
    expect(explained.sentence).toContain("non-decreasing order");
    expect(explained.sentence).not.toContain("undefined");
    expect(explained.reason).not.toContain("Step");
  });

  it("names the check input and a 1-based human step", () => {
    const explained = explainFailure({
      code: "not_sorted",
      seq: 2,
      input: { arr: [-5, -3, -9] },
    });
    expect(explained.step).toBe(3);
    expect(explained.sentence.startsWith("On check input -5, -3, -9, step 3: ")).toBe(
      true,
    );
    expect(failureLabel({ code: "not_sorted", seq: 2 })).toMatch(
      /@ step 3$/,
    );
  });
});
