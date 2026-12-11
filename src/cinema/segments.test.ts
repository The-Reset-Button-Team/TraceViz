import { describe, expect, it } from "vitest";
import { makeInput, makeRun } from "./fixtures";
import { buildCinemaScript } from "./script";
import {
  planSegments,
  prefetchOrder,
  segmentIndexForSeq,
  totalDurationMs,
} from "./segments";
import type { CinemaSegment } from "./types";

function distinctSegments(): CinemaSegment[] {
  return Array.from({ length: 5 }, (_, index) => ({
    index,
    key: `key-${String(index)}`,
    startSeq: index * 10,
    endSeq: index * 10 + 10,
    startMs: index * 1_000,
    durationMs: 1_000,
    frames: [],
  }));
}

function scriptFor(compareCount: number, trailingSwap = false) {
  return buildCinemaScript(
    makeInput(makeRun({ compareCount, trailingSwap })),
  );
}

describe("planSegments", () => {
  it("splits on the event budget (10 events by default)", () => {
    const segments = planSegments(scriptFor(12));

    expect(segments).toHaveLength(2);
    expect(segments[0]).toMatchObject({ index: 0, startSeq: 0, endSeq: 10 });
    expect(segments[1]).toMatchObject({ index: 1, startSeq: 10, endSeq: 12 });
    expect(segments[0]?.frames).toHaveLength(11);
    expect(segments[1]?.frames).toHaveLength(3);

    expect(segments[0]?.durationMs).toBe(2_200);
    expect(segments[1]?.startMs).toBe(2_200);
    expect(segments[1]?.durationMs).toBe(440);
    expect(totalDurationMs(segments)).toBe(2_640);
  });

  it("splits on the time budget when events are long", () => {
    const segments = planSegments(scriptFor(12), {
      maxEvents: 100,
      maxMs: 500,
    });

    // Each compare is 220ms, so 2 events (440ms) fit and a third would not.
    expect(segments.length).toBe(6);
    for (const segment of segments) {
      expect(segment.endSeq - segment.startSeq).toBe(2);
      expect(segment.durationMs).toBe(440);
    }
  });

  it("rebases every segment to its own start", () => {
    const segments = planSegments(scriptFor(12));
    const second = segments[1];

    expect(second?.frames[0]?.startMs).toBe(0);
    expect(second?.frames[1]?.startMs).toBe(0);
    expect(second?.frames[2]?.startMs).toBe(220);
    expect(second?.frames.map((frame) => frame.seq)).toEqual([10, 11, 12]);
  });

  it("still produces a static segment for an empty run", () => {
    const segments = planSegments(scriptFor(0));
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({
      index: 0,
      startSeq: 0,
      endSeq: 0,
      startMs: 0,
      durationMs: 0,
    });
    expect(segments[0]?.frames).toHaveLength(1);
    expect(segments[0]?.key).toMatch(/^[0-9a-f]{64}$/u);
  });
});

describe("segment key prefix reuse", () => {
  it("shares the whole prefix before a fork's divergence", () => {
    const baseline = planSegments(scriptFor(12));
    // Same first 10 events, then a swap instead of two more compares.
    const challenger = planSegments(scriptFor(10, true));

    expect(challenger[0]?.key).toBe(baseline[0]?.key);
    expect(challenger[1]?.key).not.toBe(baseline[1]?.key);
  });

  it("recomputes keys when a state-before changes", () => {
    const baseline = planSegments(scriptFor(12));
    const challenger = planSegments(scriptFor(12));
    // Rewrite the first event's payload so the prefix diverges at state 1.
    const divergentRun = makeRun({ compareCount: 12 });
    // A state-neutral read is replay-valid but changes the event payload.
    divergentRun.events[0] = {
      ...divergentRun.events[0]!,
      type: "read",
      payload: { index: 0, value: 3 },
    };
    const divergent = planSegments(
      buildCinemaScript(makeInput(divergentRun)),
    );

    expect(challenger[0]?.key).toBe(baseline[0]?.key);
    expect(divergent[0]?.key).not.toBe(baseline[0]?.key);
  });
});

describe("prefetch order", () => {
  it("delivers first, divergence, cursor-ahead, then the rest", () => {
    const segments = distinctSegments();

    const ordered = prefetchOrder(segments, {
      firstVisibleSeq: 0,
      divergenceSeq: 22,
      cursorSeq: 44,
    });
    expect(ordered.map((segment) => segment.index)).toEqual([0, 2, 3, 1, 4]);
    expect(new Set(ordered.map((segment) => segment.key)).size).toBe(5);
  });

  it("coalesces segments that share a content key", () => {
    const segments = planSegments(scriptFor(45));
    expect(segments).toHaveLength(5);
    // Identical no-op compare prefixes are the same video, so they share a key.
    expect(segments[0]?.key).toBe(segments[3]?.key);
    expect(segments[4]?.key).not.toBe(segments[0]?.key);

    const ordered = prefetchOrder(segments, {
      firstVisibleSeq: 0,
      divergenceSeq: 22,
      cursorSeq: 44,
    });
    expect(ordered.map((segment) => segment.index)).toEqual([0, 4]);
  });

  it("maps a step to the segment that contains it", () => {
    const segments = planSegments(scriptFor(45));
    expect(segmentIndexForSeq(segments, 0)).toBe(0);
    expect(segmentIndexForSeq(segments, 10)).toBe(0);
    expect(segmentIndexForSeq(segments, 11)).toBe(1);
    expect(segmentIndexForSeq(segments, 44)).toBe(4);
    expect(segmentIndexForSeq(segments, 999)).toBe(4);
    expect(segmentIndexForSeq([], 0)).toBe(-1);
  });
});
