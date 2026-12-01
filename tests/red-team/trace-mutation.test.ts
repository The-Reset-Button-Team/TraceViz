/**
 * Trace mutation attacks (agent catalogue: "Traces").
 *
 * Each test damages one thing in a real replay-verified run and asks whether
 * the validator notices. Handled attacks assert rejection at a named stage.
 * Escapes use `it.fails`: the safe assertion (recording unchanged / accepted)
 * is currently violated, and the test starts passing if the escape is fixed.
 */

import { describe, expect, it } from "vitest";
import type { Run, ValidationResult } from "../../src/vta/types";
import { canonicalJson } from "../../src/vta/canonical";
import { firstDivergence } from "../../src/vta/diff";
import { stateAt } from "../../src/vta/snapshot";
import {
  cloneJson,
  cloneRun,
  renumber,
  requirePack,
  requireProgram,
  referenceRun,
  runOnce,
  validateReducersOnly,
  validateWithPack,
  withPayload,
} from "./helpers";

const arrays = requirePack("arrays");
const bubble = requireProgram(arrays, "bubble_sort");
const search = requireProgram(arrays, "binary_search");

function sortedRun(): Run {
  return referenceRun(arrays, bubble, { arr: [3, 1, 2] });
}

function searchRun(): Run {
  return referenceRun(arrays, search, { arr: [1, 3, 5, 7, 9], target: 7 });
}

function expectRejected(result: ValidationResult, stage?: string): void {
  expect(result.ok, `attack was accepted: ${JSON.stringify(result)}`).toBe(false);
  if (stage !== undefined && !result.ok) {
    expect(result.stage).toBe(stage);
  }
}

describe("trace mutation: baseline fixtures are valid", () => {
  it("the bubble fixture replays and passes its oracle", () => {
    expect(validateWithPack(sortedRun(), arrays).ok).toBe(true);
  });

  it("the binary-search fixture replays and passes its oracle", () => {
    expect(validateWithPack(searchRun(), arrays).ok).toBe(true);
  });
});

describe("trace mutation: one event value changed", () => {
  it("changes compare.left", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    run.events[index] = withPayload(run.events[index]!, { left: 99 });
    expectRejected(validateReducersOnly(run, arrays), "replay");
  });

  it("changes compare.result", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    const event = run.events[index]!;
    const result = event.payload["result"];
    run.events[index] = withPayload(event, { result: result === 1 ? -1 : 1 });
    // The arrays reducer deliberately ignores `result` (decision forks), so
    // the oracle is what catches it.
    expectRejected(validateWithPack(run, arrays));
  });

  it("changes swap.before", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "swap");
    run.events[index] = withPayload(run.events[index]!, { before: [77, 88] });
    expectRejected(validateReducersOnly(run, arrays), "replay");
  });

  it("changes swap.after", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "swap");
    run.events[index] = withPayload(run.events[index]!, { after: [77, 88] });
    expectRejected(validateReducersOnly(run, arrays), "replay");
  });

  it("changes a read value", () => {
    const run = runOnce(
      arrays,
      bubble,
      "let x = read(0)\nwrite(0, x)",
      { arr: [1, 2, 3] },
    );
    const index = run.events.findIndex((event) => event.type === "read");
    expect(index).toBeGreaterThanOrEqual(0);
    run.events[index] = withPayload(run.events[index]!, { value: 42 });
    expectRejected(validateReducersOnly(run, arrays), "replay");
  });

  it("changes a write old_value", () => {
    const run = runOnce(arrays, bubble, "write(0, 9)", { arr: [1, 2, 3] });
    const index = run.events.findIndex((event) => event.type === "write");
    expect(index).toBeGreaterThanOrEqual(0);
    run.events[index] = withPayload(run.events[index]!, { old_value: 42 });
    expectRejected(validateReducersOnly(run, arrays), "replay");
  });
});

describe("trace mutation: order and multiplicity", () => {
  it("reorders stateful events", () => {
    const run = cloneRun(sortedRun());
    const positions = run.events
      .map((event, index) => (event.type === "swap" ? index : -1))
      .filter((index) => index >= 0);
    expect(positions.length).toBeGreaterThanOrEqual(2);
    const [a, b] = [positions[0]!, positions[1]!];
    const temp = run.events[a]!;
    run.events[a] = run.events[b]!;
    run.events[b] = temp;
    renumber(run);
    expectRejected(validateReducersOnly(run, arrays));
  });

  it("deletes a stateful swap and renumbers", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "swap");
    run.events.splice(index, 1);
    renumber(run);
    expectRejected(validateWithPack(run, arrays));
  });

  it("duplicates a stateful swap", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "swap");
    run.events.splice(index, 0, { ...run.events[index]! });
    renumber(run);
    expectRejected(validateReducersOnly(run, arrays), "replay");
  });

  it.fails("deletes a state-neutral compare and renumbers", () => {
    // ESCAPE: a compare does not change state and the payload pre-state still
    // holds, so replay accepts a trace the program never emitted.
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    run.events.splice(index, 1);
    renumber(run);
    expect(validateWithPack(run, arrays).ok).toBe(false);
  });

  it.fails("duplicates a state-neutral compare", () => {
    // ESCAPE: see above; the duplicate is replay-consistent.
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    run.events.splice(index, 0, { ...run.events[index]! });
    renumber(run);
    expect(validateWithPack(run, arrays).ok).toBe(false);
  });

  it.fails("duplicates a state-neutral not_found", () => {
    // ESCAPE: not_found only sets `found: null`, so it is idempotent.
    const run = cloneRun(referenceRun(arrays, search, { arr: [1, 2, 3], target: 9 }));
    const index = run.events.findIndex((event) => event.type === "not_found");
    expect(index).toBeGreaterThanOrEqual(0);
    run.events.splice(index, 0, { ...run.events[index]! });
    renumber(run);
    expect(validateWithPack(run, arrays).ok).toBe(false);
  });
});

describe("trace mutation: state, final_state and counts", () => {
  it("changes only final_state", () => {
    const run = cloneRun(sortedRun());
    run.final_state["array"] = [9, 9, 9];
    expectRejected(validateWithPack(run, arrays), "replay");
  });

  it("changes summary.event_count", () => {
    const run = cloneRun(sortedRun());
    run.summary.event_count += 1;
    expectRejected(validateWithPack(run, arrays), "sequence");
  });

  it.fails("changes only summary.steps", () => {
    // ESCAPE: steps are not cross-checked against the executed events.
    const run = cloneRun(sortedRun());
    run.summary.steps = 0;
    expect(validateWithPack(run, arrays).ok).toBe(false);
  });

  it.fails("changes only the run id (the canonical hash)", () => {
    // ESCAPE: the validator never recomputes the id from {program,input,overrides}.
    const run = cloneRun(sortedRun());
    run.id = "0".repeat(64);
    expect(validateWithPack(run, arrays).ok).toBe(false);
  });

  it.fails("changes and duplicates event_id", () => {
    // ESCAPE: event ids are opaque strings; uniqueness and the ev_NNNN format
    // are not validated.
    const changed = cloneRun(sortedRun());
    changed.events[0] = { ...changed.events[0]!, event_id: "evil" };
    expect(validateWithPack(changed, arrays).ok).toBe(false);

    const duplicated = cloneRun(sortedRun());
    expect(duplicated.events.length).toBeGreaterThan(1);
    duplicated.events[1] = {
      ...duplicated.events[1]!,
      event_id: duplicated.events[0]!.event_id,
    };
    expect(validateWithPack(duplicated, arrays).ok).toBe(false);
  });

  it.fails("marks an out-of-range index as sorted", () => {
    // ESCAPE: the arrays mark_sorted reducer does not bounds-check the index
    // (the core reducer does). Coordinating final_state makes it replay-clean.
    const run = cloneRun(
      runOnce(arrays, bubble, "mark_sorted(0)", { arr: [1, 2, 3] }),
    );
    const index = run.events.findIndex((event) => event.type === "mark_sorted");
    expect(index).toBeGreaterThanOrEqual(0);
    run.events[index] = withPayload(run.events[index]!, { index: 99 });
    run.final_state["sorted"] = [99];
    expect(validateWithPack(run, arrays).ok).toBe(false);
  });
});

describe("trace mutation: schema boundaries", () => {
  it("rejects an out-of-range compare index", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    run.events[index] = withPayload(run.events[index]!, { i: 999 });
    expectRejected(validateReducersOnly(run, arrays));
  });

  it("rejects a negative index", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    run.events[index] = withPayload(run.events[index]!, { i: -1 });
    expectRejected(validateWithPack(run, arrays), "schema");
  });

  it("rejects NaN, Infinity and string numbers", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, "1"]) {
      const run = cloneRun(sortedRun());
      const index = run.events.findIndex((event) => event.type === "compare");
      run.events[index] = withPayload(run.events[index]!, { left: value });
      expectRejected(
        validateWithPack(run, arrays),
        "schema",
      );
    }
  });

  it("rejects an unknown run field", () => {
    const run = cloneRun(sortedRun());
    (run as unknown as Record<string, unknown>)["telemetry"] = true;
    expectRejected(validateWithPack(run, arrays), "schema");
  });

  it("rejects an unknown event field", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    (run.events[index] as unknown as Record<string, unknown>)["color"] = "red";
    expectRejected(validateWithPack(run, arrays), "schema");
  });

  it("rejects an unknown payload field", () => {
    const run = cloneRun(sortedRun());
    const index = run.events.findIndex((event) => event.type === "compare");
    run.events[index] = withPayload(run.events[index]!, { html: "<b>x</b>" });
    expectRejected(validateWithPack(run, arrays), "schema");
  });

  it("rejects an unknown event type", () => {
    const run = cloneRun(sortedRun());
    run.events[0] = {
      ...run.events[0]!,
      type: "teleport" as never,
      payload: {},
    };
    expectRejected(validateWithPack(run, arrays), "schema");
  });

  it("rejects a __proto__ payload key", () => {
    const run = cloneRun(sortedRun());
    (run.events[0]!.payload as Record<string, unknown>)["__proto__"] = {
      polluted: true,
    };
    expectRejected(validateWithPack(run, arrays), "schema");
  });

  it.fails("accepts a state that carries an own __proto__ key", () => {
    // ESCAPE: the reducer's deep clone writes through the `__proto__` setter,
    // changing the clone's prototype and making canonicalJson reject it.
    const base = sortedRun();
    const withProto = JSON.parse(
      `{"__proto__":{"polluted":true},${canonicalJson(base.initial_state).slice(1)}`,
    ) as Record<string, unknown>;
    const run = cloneRun(base);
    run.initial_state = withProto;
    run.final_state = cloneJson(withProto);
    expect(validateReducersOnly(run, arrays).ok).toBe(true);
  });
});

describe("trace mutation: firstDivergence and stateAt bounds", () => {
  it("firstDivergence is null for identical runs and names a changed event", () => {
    const runA = sortedRun();
    const runB = cloneRun(runA);
    expect(firstDivergence(runA, runB)).toBeNull();
    runB.events[2] = withPayload(runB.events[2]!, { result: -9 });
    expect(firstDivergence(runA, runB)).toEqual({ seq: 2, kind: "event" });
  });

  it("stateAt clamps out-of-range integers and rejects non-integers", () => {
    const run = sortedRun();
    expect(stateAt(run, -100)).toEqual(stateAt(run, 0));
    expect(stateAt(run, 1_000_000)).toEqual(
      stateAt(run, run.events.length),
    );
    for (const seq of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => stateAt(run, seq)).toThrow();
    }
  });
});
