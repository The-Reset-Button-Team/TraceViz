import { describe, expect, it } from "vitest";
import { createTelemetry } from "./telemetry";
import type { CinemaTelemetryEvent } from "./types";

describe("createTelemetry", () => {
  it("summarises the Cinema promise metrics", () => {
    const telemetry = createTelemetry();

    telemetry.record({ kind: "health", ok: true, ms: 12 });
    telemetry.record({ kind: "health", ok: false, ms: 4 });
    telemetry.record({ kind: "segment_requested", key: "a" });
    telemetry.record({ kind: "segment_requested", key: "b" });
    telemetry.record({ kind: "segment_cache_hit", key: "a" });
    telemetry.record({ kind: "first_frame", ms: 350 });
    telemetry.record({ kind: "first_frame", ms: 999 });
    telemetry.record({ kind: "fork_update", ms: 40, reused: 3 });
    telemetry.record({ kind: "playback_drift", ms: -80 });
    telemetry.record({ kind: "playback_drift", ms: 130 });
    telemetry.record({ kind: "dropped_frames", count: 2 });
    telemetry.record({ kind: "dropped_frames", count: 5 });
    telemetry.record({ kind: "export", ms: 900, bytes: 1_024 });
    telemetry.record({ kind: "export", ms: 1_100, bytes: 2_048 });

    const summary = telemetry.summary();
    expect(summary.eventCount).toBe(14);
    expect(summary.healthProbes).toBe(2);
    expect(summary.healthFailures).toBe(1);
    expect(summary.healthMs).toBe(4);
    expect(summary.segmentsRequested).toBe(2);
    expect(summary.cacheHits).toBe(1);
    expect(summary.ttffMs).toBe(350);
    expect(summary.forkUpdates).toBe(1);
    expect(summary.forkReused).toBe(3);
    expect(summary.driftEvents).toBe(2);
    expect(summary.driftMs).toBe(130);
    expect(summary.droppedFrames).toBe(7);
    expect(summary.exportCount).toBe(2);
    expect(summary.exportMs).toBe(1_100);
    expect(summary.exportBytes).toBe(2_048);
  });

  it("notifies subscribers and serialises to JSON", () => {
    const telemetry = createTelemetry();
    const seen: CinemaTelemetryEvent[] = [];
    const unsubscribe = telemetry.subscribe((event) => seen.push(event));

    telemetry.record({ kind: "seek", seq: 4 });
    telemetry.record({ kind: "speed_change", speed: 2 });
    unsubscribe();
    telemetry.record({ kind: "seek", seq: 5 });

    expect(seen).toHaveLength(2);
    const json = telemetry.toJSON();
    expect(json.events).toHaveLength(3);
    expect(json.summary.eventCount).toBe(3);

    const parsed = JSON.parse(JSON.stringify(json)) as {
      events: unknown[];
      summary: { eventCount: number };
    };
    expect(parsed.events).toHaveLength(3);
    expect(parsed.summary.eventCount).toBe(3);
  });

  it("caps the buffer without losing summary counters", () => {
    const telemetry = createTelemetry({ maxEvents: 2 });
    telemetry.record({ kind: "segment_cache_hit", key: "a" });
    telemetry.record({ kind: "segment_cache_hit", key: "b" });
    telemetry.record({ kind: "segment_cache_hit", key: "c" });

    expect(telemetry.size()).toBe(2);
    expect(telemetry.events()).toEqual([
      { kind: "segment_cache_hit", key: "b" },
      { kind: "segment_cache_hit", key: "c" },
    ]);
    expect(telemetry.summary().cacheHits).toBe(3);
  });

  it("clears the buffer and counters", () => {
    const telemetry = createTelemetry();
    telemetry.record({ kind: "first_frame", ms: 100 });
    telemetry.clear();

    expect(telemetry.size()).toBe(0);
    expect(telemetry.summary()).toMatchObject({
      eventCount: 0,
      ttffMs: null,
      cacheHits: 0,
      driftMs: 0,
      droppedFrames: 0,
      exportCount: 0,
    });
  });
});
