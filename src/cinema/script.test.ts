import { describe, expect, it } from "vitest";
import { narrate } from "../narration/narrate";
import { canonicalHashSync } from "../vta/canonical";
import { stateAt } from "../vta/snapshot";
import { makeInput, makeRun } from "./fixtures";
import { buildCinemaScript, scriptDurationMs } from "./script";
import {
  CINEMA_CANVAS_HEIGHT,
  CINEMA_CANVAS_WIDTH,
  CINEMA_FPS,
  CINEMA_LAYOUT_VERSION,
  CINEMA_RENDERER_VERSION,
  CINEMA_SCHEMA_VERSION,
} from "./types";

describe("buildCinemaScript", () => {
  it("builds one frame per state, frame 0 being the initial state", () => {
    const run = makeRun({ compareCount: 3 });
    const script = buildCinemaScript(makeInput(run));

    expect(script.frames).toHaveLength(run.events.length + 1);
    expect(script.frames.map((frame) => frame.seq)).toEqual([0, 1, 2, 3]);

    const first = script.frames[0];
    expect(first?.event).toBeNull();
    expect(first?.narration).toBe("");
    expect(first?.durationMs).toBe(0);
    expect(first?.startMs).toBe(0);
  });

  it("takes narration, events and state hashes from the trace", () => {
    const run = makeRun({ compareCount: 3 });
    const script = buildCinemaScript(makeInput(run));

    for (let seq = 1; seq <= run.events.length; seq += 1) {
      const frame = script.frames[seq];
      const event = run.events[seq - 1];
      expect(frame).toBeDefined();
      expect(event).toBeDefined();
      if (frame === undefined || event === undefined) {
        continue;
      }
      expect(frame.event).toEqual({ type: event.type, payload: event.payload });
      expect(frame.narration).toBe(narrate(event));
      expect(frame.stateHash).toBe(canonicalHashSync(stateAt(run, seq)));
    }
  });

  it("uses recipe durations to lay frames on the timeline", () => {
    const run = makeRun({ compareCount: 1, trailingSwap: true });
    const script = buildCinemaScript(makeInput(run));

    // compare = 220ms, swap = 320ms
    expect(script.frames[1]?.durationMs).toBe(220);
    expect(script.frames[2]?.durationMs).toBe(320);
    expect(script.frames[1]?.startMs).toBe(0);
    expect(script.frames[2]?.startMs).toBe(220);
    expect(scriptDurationMs(script)).toBe(540);
  });

  it("reports changed scene entities per step", () => {
    const run = makeRun({ compareCount: 1, trailingSwap: true });
    const script = buildCinemaScript(makeInput(run));

    const swapFrame = script.frames[2];
    expect(swapFrame?.changedIds).toContain("item:0");
    expect(swapFrame?.changedIds).toContain("item:1");
    // The untouched cell is not re-animated.
    expect(swapFrame?.changedIds).not.toContain("item:2");
  });

  it("accepts program-line narration notes without leaking digits", () => {
    const run = makeRun({ compareCount: 1, sourceLine: 7 });
    const script = buildCinemaScript(makeInput(run), {
      notes: { 7: "Check {left} against {right}" },
    });
    expect(script.frames[1]?.narration).toBe("Check 3 against 1.");
  });

  it("carries provenance, fork and divergence", () => {
    const run = makeRun({ compareCount: 2 });
    const script = buildCinemaScript(
      makeInput(run, {
        fork: { seq: 1, kind: "data", summary: "changed a value" },
        divergence: { seq: 1, baselineSeq: 1 },
      }),
    );

    expect(script.schemaVersion).toBe(CINEMA_SCHEMA_VERSION);
    expect(script.rendererVersion).toBe(CINEMA_RENDERER_VERSION);
    expect(script.layoutVersion).toBe(CINEMA_LAYOUT_VERSION);
    expect(script.canvas).toEqual({
      width: CINEMA_CANVAS_WIDTH,
      height: CINEMA_CANVAS_HEIGHT,
      fps: CINEMA_FPS,
    });
    expect(script.provenance.authoritative).toBe("svg");
    expect(script.provenance.runId).toBe(run.id);
    expect(script.provenance.packId).toBe("arrays");
    expect(script.fork).toEqual({ seq: 1, kind: "data", summary: "changed a value" });
    expect(script.divergence).toEqual({ seq: 1, baselineSeq: 1 });
  });

  it("is deterministic for the same input", () => {
    const run = makeRun({ compareCount: 2 });
    const first = buildCinemaScript(makeInput(run));
    const second = buildCinemaScript(makeInput(run));
    expect(second).toEqual(first);
  });
});
