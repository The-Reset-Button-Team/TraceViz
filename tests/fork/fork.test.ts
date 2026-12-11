/**
 * Fork contract (docs/vta-spec.md section 6).
 *
 * Expectations below are derived from the specification, not from src/fork
 * behaviour. The suite consumes only the public src/fork surface plus the
 * shared support helpers and the arrays pack input.
 *
 * Spec section 6:
 *   - data fork at seq k equals a fresh run on the edited input;
 *   - decision fork overrides one builtin result and resumes from before it;
 *   - code fork uses new program text, restarts at step 0, compares baseline;
 *   - max four live branches, oldest non-pinned pruned, parents never mutated;
 *   - firstDivergence is the first event type/payload difference, else null;
 *   - a check run is N=50 seeded inputs, passes(N) or the first failing input.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import type { Input, Run } from "../../src/vta/types";
import {
  CHECK_INPUT_COUNT,
  MAX_LIVE_BRANCHES,
  baselineRun,
  checksLabel,
  combineLabels,
  compareToBaseline,
  createRoot,
  effectiveInput,
  errorLabel,
  executeRun,
  explainFailure,
  explainSentence,
  failureLabel,
  fork,
  labelRun,
  limitLabel,
  pinRun,
  referenceLabel,
  rerun,
  runChecks,
  type RunTree,
} from "../../src/fork";
import { canonicalJson, firstDivergence } from "../support/vta";
import { findProgram, getPack } from "../support/packs";

function requirePack(id: string): Pack {
  const pack = getPack(id);
  if (pack === undefined) {
    throw new Error(`test setup: pack '${id}' is not registered`);
  }
  return pack;
}

const arraysPack = requirePack("arrays");
const bubble = findProgram(arraysPack, /bubble/i);
if (bubble === undefined) {
  throw new Error("test setup: arrays pack is missing bubble sort");
}
const insertion = findProgram(arraysPack, /insertion/i);
if (insertion === undefined) {
  throw new Error("test setup: arrays pack is missing insertion sort");
}

const INPUT: Input = { arr: [5, 4, 3, 2, 1] };
const BUBBLE_OPTIONS = { pack: arraysPack, algo: "bubble_sort" } as const;
const INSERTION_OPTIONS = {
  pack: arraysPack,
  algo: "insertion_sort",
} as const;

function rootOf(tree: RunTree): Run {
  const run = tree.runs[tree.rootId];
  if (run === undefined) {
    throw new Error("run tree is missing its root run");
  }
  return run;
}

/** The single run a fork added to the tree. */
function newRun(before: RunTree, after: RunTree): Run {
  const id = Object.keys(after.runs).find(
    (key) => before.runs[key] === undefined,
  );
  if (id === undefined) {
    throw new Error("fork did not add a run");
  }
  const run = after.runs[id];
  if (run === undefined) {
    throw new Error("new run is missing from the tree");
  }
  return run;
}

function liveBranches(tree: RunTree): string[] {
  return tree.order.filter(
    (id) => id !== tree.rootId && tree.runs[id] !== undefined,
  );
}

/** A data edit: change one array value in a copy of the input. */
function withValue(input: Input, index: number, value: number): Input {
  const array = input["arr"];
  if (!Array.isArray(array)) {
    throw new Error("fixture input must have an 'arr' array");
  }
  const next = [...(array as number[])];
  next[index] = value;
  return { ...input, arr: next };
}

function cloneRun(run: Run): Run {
  return JSON.parse(JSON.stringify(run)) as Run;
}

/** Type + payload is the spec's definition of event equality. */
function eventKey(event: Run["events"][number] | undefined): string {
  if (event === undefined) {
    throw new Error("missing event at the requested seq");
  }
  return canonicalJson({ type: event.type, payload: event.payload });
}

const NON_BUILTIN_EVENTS: ReadonlySet<string> = new Set([
  "checkpoint",
  "call",
  "return",
]);

/** 0-based builtin-call index of the event at `eventSeq`. */
function builtinCallIndexAt(run: Run, eventSeq: number): number {
  let calls = 0;
  for (let index = 0; index < eventSeq; index += 1) {
    const type = run.events[index]?.type;
    if (type !== undefined && !NON_BUILTIN_EVENTS.has(type)) {
      calls += 1;
    }
  }
  return calls;
}

function compareEventSeqs(run: Run): number[] {
  return run.events
    .map((event, index) => (event.type === "compare" ? index : -1))
    .filter((index) => index >= 0);
}

describe("fork engine (Phase 2)", () => {
  it("a data fork at seq k equals a fresh run on the edited input", () => {
    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const edited = withValue(INPUT, 2, 0);
    const fresh = executeRun(bubble.source, edited, BUBBLE_OPTIONS);

    // Start-of-trace and interior seqs must both converge on the same fresh
    // run because the edit is part of the input.
    for (const seq of [0, 5]) {
      const forked = fork(tree, parent.id, seq, {
        kind: "data",
        index: 2,
        value: 0,
      });
      const branch = newRun(tree, forked);

      expect(branch.parent).toEqual({ runId: parent.id, seq });
      expect(canonicalJson(branch.input)).toBe(canonicalJson(edited));
      expect(canonicalJson(branch.events)).toBe(
        canonicalJson(fresh.events),
      );
      expect(canonicalJson(branch.initial_state)).toBe(
        canonicalJson(fresh.initial_state),
      );
      expect(canonicalJson(branch.final_state)).toBe(
        canonicalJson(fresh.final_state),
      );
      expect(branch.status).toBe(fresh.status);
    }
  });

  it("a data fork at a checkpoint reuses the parent prefix and diverges there", () => {
    const longInput: Input = {
      arr: Array.from({ length: 16 }, (_, index) => 15 - index),
    };
    const tree = createRoot(bubble.source, longInput, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const parentBefore = canonicalJson(parent);

    const forked = fork(tree, parent.id, 60, {
      kind: "data",
      index: 0,
      value: 99,
    });
    const branch = newRun(tree, forked);

    // Every event before the nearest checkpoint (50) is the parent's, byte for
    // byte; the fork may only differ from the checkpoint onward.
    expect(canonicalJson(branch.events.slice(0, 50))).toBe(
      canonicalJson(parent.events.slice(0, 50)),
    );
    const divergence = firstDivergence(parent, branch);
    expect(divergence).not.toBeNull();
    expect((divergence?.seq ?? 0) >= 50).toBe(true);
    expect(branch.parent).toEqual({ runId: parent.id, seq: 60 });
    expect(canonicalJson(parent)).toBe(parentBefore);
  });

  it("a decision override changes only events at or after the overridden builtin call, and leaves the parent unchanged", () => {
    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const parentBefore = canonicalJson(parent);

    const comparable = compareEventSeqs(parent);
    const eventSeq = comparable[1];
    if (eventSeq === undefined) {
      throw new Error("fixture trace needs at least two compare events");
    }
    const target = parent.events[eventSeq];
    if (target === undefined) {
      throw new Error("fixture trace is missing the selected compare");
    }
    const current = target.payload["result"];
    if (current !== -1 && current !== 0 && current !== 1) {
      throw new Error("fixture compare event has no valid result");
    }
    const forced = current === 1 ? -1 : 1;
    const atBuiltinCall = builtinCallIndexAt(parent, eventSeq);

    const forked = fork(tree, parent.id, eventSeq, {
      kind: "decision",
      atBuiltinCall,
      returnValue: forced,
    });
    const branch = newRun(tree, forked);

    // Everything before the overridden call is untouched.
    for (let index = 0; index < eventSeq; index += 1) {
      expect(eventKey(branch.events[index])).toBe(
        eventKey(parent.events[index]),
      );
    }
    expect(branch.events[eventSeq]?.payload["result"]).toBe(forced);
    expect(branch.parent).toEqual({ runId: parent.id, seq: eventSeq });
    expect(firstDivergence(parent, branch)).toEqual({
      seq: eventSeq,
      kind: "event",
    });

    // The fork never writes through to its parent.
    expect(canonicalJson(parent)).toBe(parentBefore);
  });

  it("a code fork restarts at step 0 and keeps the baseline lane comparable", () => {
    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const fresh = executeRun(insertion.source, parent.input, INSERTION_OPTIONS);

    const forked = rerun(tree, parent.id, insertion.source);
    const branch = newRun(tree, forked);

    expect(branch.program).toBe(insertion.source);
    expect(branch.parent).toEqual({ runId: parent.id, seq: 0 });
    expect(branch.algo).toBe("insertion_sort");
    expect(branch.events[0]?.seq).toBe(0);
    expect(canonicalJson(branch.events)).toBe(canonicalJson(fresh.events));
    expect(canonicalJson(branch.input)).toBe(canonicalJson(parent.input));

    // Baseline lane: same input, reference program, first divergence reported.
    const baseline = baselineRun(branch, bubble, BUBBLE_OPTIONS);
    expect(baseline.parent).toBeUndefined();
    expect(canonicalJson(baseline.input)).toBe(
      canonicalJson(effectiveInput(branch)),
    );
    expect(compareToBaseline(branch, baseline)).not.toBeNull();
  });

  it("a code fork from a data-edited parent materialises the edit and drops decision overrides", () => {
    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const editedTree = fork(tree, parent.id, 0, {
      kind: "data",
      index: 2,
      value: 0,
    });
    const editedBranch = newRun(tree, editedTree);

    const codeTree = rerun(editedTree, editedBranch.id, insertion.source);
    const codeBranch = newRun(editedTree, codeTree);

    expect(codeBranch.overrides).toEqual([]);
    expect(canonicalJson(codeBranch.input)).toBe(
      canonicalJson(effectiveInput(editedBranch)),
    );
  });

  it("firstDivergence reports the first differing event seq and is null for identical runs", () => {
    const first = executeRun(bubble.source, INPUT, BUBBLE_OPTIONS);
    const second = executeRun(bubble.source, INPUT, BUBBLE_OPTIONS);
    expect(firstDivergence(first, second)).toBeNull();

    const at = 3;
    const payloadChanged = cloneRun(first);
    const payloadTarget = payloadChanged.events[at];
    if (payloadTarget === undefined) {
      throw new Error("fixture trace is too short");
    }
    payloadChanged.events[at] = {
      ...payloadTarget,
      payload: { ...payloadTarget.payload, result: 999 },
    };
    expect(firstDivergence(first, payloadChanged)).toEqual({
      seq: at,
      kind: "event",
    });

    const typeChanged = cloneRun(first);
    const typeTarget = typeChanged.events[at];
    if (typeTarget === undefined) {
      throw new Error("fixture trace is too short");
    }
    typeChanged.events[at] = {
      ...typeTarget,
      type: "found",
      payload: {},
    };
    expect(firstDivergence(first, typeChanged)).toEqual({
      seq: at,
      kind: "event",
    });

    const truncated = cloneRun(first);
    truncated.events = truncated.events.slice(0, at);
    expect(firstDivergence(first, truncated)).toEqual({
      seq: at,
      kind: "event",
    });
  });

  it("forking never mutates a parent run or its events", () => {
    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const parentBefore = canonicalJson(parent);
    const eventsBefore = canonicalJson(parent.events);
    const runsBefore = canonicalJson(tree.runs);

    const comparable = compareEventSeqs(parent);
    const eventSeq = comparable[1];
    if (eventSeq === undefined) {
      throw new Error("fixture trace needs at least two compare events");
    }
    const result = parent.events[eventSeq]?.payload["result"];
    const forced = result === 1 ? -1 : 1;

    fork(tree, parent.id, 2, { kind: "data", index: 0, value: 9 });
    fork(tree, parent.id, eventSeq, {
      kind: "decision",
      atBuiltinCall: builtinCallIndexAt(parent, eventSeq),
      returnValue: forced,
    });
    rerun(tree, parent.id, insertion.source);

    expect(canonicalJson(parent)).toBe(parentBefore);
    expect(canonicalJson(parent.events)).toBe(eventsBefore);
    expect(canonicalJson(tree.runs)).toBe(runsBefore);
  });

  it("an out-of-range seq is conservative: invalid indices error and past-the-end forks stay fresh-run equivalent", () => {
    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const parent = rootOf(tree);
    const parentBefore = canonicalJson(parent);
    const beyond = parent.events.length + 100;
    const edited = withValue(INPUT, 1, 42);
    const fresh = executeRun(bubble.source, edited, BUBBLE_OPTIONS);

    // Past the last event: either a clean error or the fresh-run trace.
    let branch: Run | null = null;
    try {
      branch = newRun(
        tree,
        fork(tree, parent.id, beyond, {
          kind: "data",
          index: 1,
          value: 42,
        }),
      );
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
    }
    if (branch !== null) {
      expect(branch.parent).toEqual({ runId: parent.id, seq: beyond });
      expect(canonicalJson(branch.events)).toBe(
        canonicalJson(fresh.events),
      );
      expect(canonicalJson(branch.final_state)).toBe(
        canonicalJson(fresh.final_state),
      );
    }

    // A non-existent builtin call is a conservative no-op.
    let decisionBranch: Run | null = null;
    try {
      decisionBranch = newRun(
        tree,
        fork(tree, parent.id, parent.events.length, {
          kind: "decision",
          atBuiltinCall: 10_000,
          returnValue: 0,
        }),
      );
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
    }
    if (decisionBranch !== null) {
      expect(canonicalJson(decisionBranch.events)).toBe(
        canonicalJson(parent.events),
      );
    }

    // Negative and fractional seq values are rejected.
    expect(() =>
      fork(tree, parent.id, -1, { kind: "data", index: 0, value: 0 }),
    ).toThrow();
    expect(() =>
      fork(tree, parent.id, 1.5, { kind: "data", index: 0, value: 0 }),
    ).toThrow();

    expect(canonicalJson(tree.runs[parent.id])).toBe(parentBefore);
  });

  it("respects the four live branch cap and prunes the oldest non-pinned branch", () => {
    let tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const rootId = tree.rootId;
    const branchIds: string[] = [];

    // Fill the cap with non-root branches; the root is the trunk.
    for (let index = 0; index < MAX_LIVE_BRANCHES; index += 1) {
      const next = fork(tree, rootId, 0, {
        kind: "data",
        index,
        value: 100 + index,
      });
      branchIds.push(newRun(tree, next).id);
      tree = next;
    }
    expect(MAX_LIVE_BRANCHES).toBe(4);
    expect(liveBranches(tree)).toHaveLength(MAX_LIVE_BRANCHES);
    expect(tree.runs[rootId]).toBeDefined();

    // One more branch prunes the oldest non-pinned one.
    const overflow = fork(tree, rootId, 0, {
      kind: "data",
      index: 4,
      value: 200,
    });
    const overflowRun = newRun(tree, overflow);
    tree = overflow;
    expect(liveBranches(tree)).toHaveLength(MAX_LIVE_BRANCHES);
    expect(tree.runs[branchIds[0] as string]).toBeUndefined();
    expect(tree.runs[overflowRun.id]).toBeDefined();

    // A pinned oldest branch survives; the next oldest is pruned instead.
    const pinnedId = branchIds[1] as string;
    tree = pinRun(tree, pinnedId);
    const afterPin = fork(tree, rootId, 0, {
      kind: "data",
      index: 3,
      value: 300,
    });
    const afterPinRun = newRun(tree, afterPin);
    tree = afterPin;

    expect(liveBranches(tree)).toHaveLength(MAX_LIVE_BRANCHES);
    expect(tree.pinned).toContain(pinnedId);
    expect(tree.runs[pinnedId]).toBeDefined();
    expect(tree.runs[branchIds[2] as string]).toBeUndefined();
    expect(tree.runs[afterPinRun.id]).toBeDefined();
  });

  it("trust labels never upgrade and match run status or failure", () => {
    expect(referenceLabel()).toBe("Reference");
    expect(checksLabel({ ok: true, passes: 50, total: 50 })).toBe(
      "Passes checks (50 inputs)",
    );
    expect(errorLabel("boom")).toBe("Error: boom");
    expect(limitLabel()).toBe("Stopped: step limit");
    expect(failureLabel({ code: "not_sorted", seq: 7 })).toMatch(
      /^Fails: .+ @ step 8$/,
    );

    // combineLabels keeps the weaker label in either argument order.
    expect(combineLabels("Reference", "Passes checks (50 inputs)")).toBe(
      "Passes checks (50 inputs)",
    );
    expect(combineLabels("Passes checks (50 inputs)", "Reference")).toBe(
      "Passes checks (50 inputs)",
    );
    expect(combineLabels("Reference", "Fails: x @ step 1")).toBe(
      "Fails: x @ step 1",
    );
    expect(combineLabels("Fails: x @ step 1", "Reference")).toBe(
      "Fails: x @ step 1",
    );
    expect(combineLabels("Fails: x @ step 1", "Error: boom")).toBe(
      "Error: boom",
    );
    expect(combineLabels("Error: boom", "Stopped: step limit")).toBe(
      "Stopped: step limit",
    );

    const tree = createRoot(bubble.source, INPUT, BUBBLE_OPTIONS);
    const root = rootOf(tree);
    const passing = { ok: true, passes: 50, total: 50 } as const;
    expect(labelRun(root, { reference: true })).toBe("Reference");
    expect(labelRun(root, { checks: passing })).toBe(
      "Passes checks (50 inputs)",
    );

    // A stopped run cannot be upgraded to Reference or Passes checks.
    const stopped = executeRun(bubble.source, INPUT, {
      ...BUBBLE_OPTIONS,
      limits: { maxSteps: 3 },
    });
    expect(stopped.status).toBe("limit");
    expect(labelRun(stopped, { reference: true, checks: passing })).toBe(
      "Stopped: step limit",
    );

    const errored = executeRun("let x = 1 / 0", {});
    expect(errored.status).toBe("error");
    expect(labelRun(errored, { reference: true })).toMatch(/^Error: /);

    // A run carrying a validator failure is labelled with its step.
    const failed = cloneRun(root);
    failed.failure = {
      code: "not_sorted",
      seq: 7,
      message: "the final array is not sorted",
    };
    expect(labelRun(failed, { reference: true })).toMatch(
      /^Fails: .+ @ step 8$/,
    );
    expect(labelRun(failed, { checks: passing })).toMatch(/^Fails: /);
  });
});

describe("fork checks and explanations", () => {
  it("checkRun on learner code returns passes(50) or the first failing input", () => {
    expect(CHECK_INPUT_COUNT).toBe(50);

    const reference = runChecks(bubble.source, arraysPack, {
      algo: "bubble_sort",
    });
    expect(reference.ok).toBe(true);
    if (reference.ok) {
      expect(reference.passes).toBe(50);
      expect(reference.total).toBe(50);
      expect(checksLabel(reference)).toBe("Passes checks (50 inputs)");
    }

    // Valid events but the wrong final array: sorted inputs are left unsorted.
    const wrong = ["if n > 1 then", "  swap(0, n - 1)", "end"].join("\n");
    const failing = runChecks(wrong, arraysPack, { algo: "bubble_sort" });
    if (failing.ok) {
      throw new Error("the deliberately wrong program passed all checks");
    }
    expect(failing.total).toBe(50);
    expect(failing.passes).toBeLessThan(failing.total);
    expect(failing.error.message.length).toBeGreaterThan(0);
    expect(checksLabel(failing)).toMatch(/^(Fails:|Error:|Stopped:)/);
    if (failing.shrunk !== null) {
      expect(failing.shrunk.error.code).toBe(failing.error.code);
      expect(failing.shrunk.error.stage).toBe(failing.error.stage);
    }
  });

  it("checkRun is deterministic for the same seeded inputs", () => {
    const wrong = ["if n > 1 then", "  swap(0, n - 1)", "end"].join("\n");
    const first = runChecks(wrong, arraysPack, {
      algo: "bubble_sort",
      shrink: false,
    });
    const second = runChecks(wrong, arraysPack, {
      algo: "bubble_sort",
      shrink: false,
    });
    if (first.ok || second.ok) {
      throw new Error("expected the wrong program to fail");
    }
    expect(second.seed).toBe(first.seed);
    expect(canonicalJson(second.input)).toBe(canonicalJson(first.input));
    expect(second.error.code).toBe(first.error.code);
    expect(second.passes).toBe(first.passes);
  });

  it("failure explanations are templates that name the failing step", () => {
    const failure = {
      code: "not_sorted",
      seq: 31,
      expected: [1, 2, 3],
      actual: [2, 1, 3],
    };
    const once = explainFailure(failure);
    const twice = explainFailure(failure);

    expect(once.step).toBe(32);
    expect(once.sentence).toBe(twice.sentence);
    expect(once.sentence).toMatch(/^Step 32: .+\.$/);
    expect(once.reason.startsWith("Step")).toBe(false);
    expect(explainSentence(failure)).toBe(once.sentence);

    // Templates come from {code, seq, expected, actual}; a message is not
    // trusted and must not be echoed into the displayed sentence.
    const withMessage = explainFailure({
      code: "not_sorted",
      seq: 31,
      message: "<script>alert(1)</script>",
    });
    expect(withMessage.sentence).not.toContain("<script>");
  });
});
