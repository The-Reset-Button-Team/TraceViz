import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DivergenceMark, LaneStage, firstDivergence } from "./lanes";
import type { Run, TraceEvent } from "../vta/types";

function event(seq: number, type: TraceEvent["type"], payload: Record<string, unknown>): TraceEvent {
  return { seq, event_id: `e${seq}`, type, payload };
}

const run: Run = {
  id: "run:test",
  algo: "bubble_sort",
  program: "reference",
  input: {},
  overrides: [],
  events: [],
  initial_state: { arr: [3, 1, 2], sorted: [] },
  final_state: { arr: [1, 2, 3], sorted: [0, 1, 2] },
  status: "completed",
  summary: { event_count: 0, steps: 0 },
};

describe("firstDivergence", () => {
  it("returns null for identical traces", () => {
    const a = [event(0, "compare", { i: 0, j: 1 })];
    const b = [event(0, "compare", { i: 0, j: 1 })];
    expect(firstDivergence(a, b)).toBeNull();
  });

  it("splits on event type and payload differences", () => {
    const a = [event(0, "compare", { i: 0 })];
    const b = [event(0, "swap", { i: 0 })];
    expect(firstDivergence(a, b)).toBe(0);

    const c = [event(0, "compare", { i: 0 })];
    const d = [event(0, "compare", { i: 1 })];
    expect(firstDivergence(c, d)).toBe(0);
  });

  it("splits at the first missing seq when one trace is a prefix", () => {
    const a = [event(0, "compare", { i: 0 })];
    const b = [event(0, "compare", { i: 0 }), event(1, "swap", { i: 0 })];
    expect(firstDivergence(a, b)).toBe(1);
  });
});

describe("LaneStage", () => {
  it("draws a lane from stateAt and shares the cursor via props", () => {
    const baseline = renderToStaticMarkup(
      createElement(LaneStage, {
        lane: "baseline",
        run,
        seq: 0,
        template: "ArrayRow",
      }),
    );
    const challenger = renderToStaticMarkup(
      createElement(LaneStage, {
        lane: "challenger",
        run,
        seq: 0,
        template: "ArrayRow",
      }),
    );
    expect(baseline).toContain('data-lane="baseline"');
    expect(baseline).toContain('data-seq="0"');
    expect(baseline).toContain('data-entity-id="cell:0"');
    expect(challenger).toContain('data-lane="challenger"');
    expect(challenger).toContain('data-template="ArrayRow"');
  });

  it("renders the same seq on both lanes", () => {
    const html = renderToStaticMarkup(
      createElement(LaneStage, {
        lane: "challenger",
        run,
        seq: 1,
        template: "ArrayRow",
        reducedMotion: true,
      }),
    );
    expect(html).toContain('data-seq="1"');
    expect(html).toContain(">3<");
  });

  it("uses the event recipe and highlights its operands", () => {
    const html = renderToStaticMarkup(
      createElement(LaneStage, {
        lane: "baseline",
        run,
        seq: 1,
        template: "ArrayRow",
        event: event(0, "compare", { i: 0, j: 1 }),
      }),
    );
    expect(html).toContain('data-recipe="lift"');
    expect(html).toContain('data-state="compare"');
    expect(html).toContain('data-target="cell:0"');
    expect(html).toContain('data-target="cell:1"');
  });
});

describe("DivergenceMark", () => {
  it("marks a split step", () => {
    const html = renderToStaticMarkup(
      createElement(DivergenceMark, { divergenceSeq: 3, eventCount: 10 }),
    );
    expect(html).toContain('data-diverged="true"');
    expect(html).toContain('data-divergence-seq="3"');
    expect(html).toContain("split at step 3");
  });

  it("reports identical lanes without a split", () => {
    const html = renderToStaticMarkup(
      createElement(DivergenceMark, { divergenceSeq: null, eventCount: 10 }),
    );
    expect(html).toContain('data-diverged="false"');
    expect(html).toContain("lanes identical");
  });
});
